import { Provider } from '@a-type/ui';
import { Client } from '@atproto/lex';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createElement, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
  createReadingTab,
  storeReadingTabScrollPosition,
} from '../../lib/bible/reading-tabs';
import { normalizeVerseSelection } from '../../lib/bible/selection';
import type { AnnotationRecord } from '../../lib/annotations/collections';
import type * as AtprotoClient from '../../lib/atproto/client';
import type * as BibleSource from '../../lib/bible/source';
import type * as TranslationQueries from '../../queries/translations';
import { AnnotationView } from '../annotations/AnnotationView';
import { VerseSelectionProvider } from '../annotations/VerseSelection';
import { BibleSearch } from '../search/BibleSearch';
import { useSelectTranslation } from './useSelectTranslation';
import { ReaderTranslationSelect } from './ReaderTranslationSelect';

const { fetchManifest, fetchSource, authenticatedClient } = vi.hoisted(() => ({
  fetchManifest: vi.fn(),
  fetchSource: vi.fn(),
  authenticatedClient: vi.fn(),
}));
vi.mock('../../lib/atproto/client', async (importOriginal) => ({
  ...(await importOriginal<typeof AtprotoClient>()),
  getAuthenticatedHappyViewClient: authenticatedClient,
}));
vi.mock('../../lib/bible/source', async (importOriginal) => ({
  ...(await importOriginal<typeof BibleSource>()),
  fetchTranslationManifest: fetchManifest,
  fetchTranslationSource: fetchSource,
}));
vi.mock('../../queries/translations', async (importOriginal) => ({
  ...(await importOriginal<typeof TranslationQueries>()),
  translationsQueryOptions: {
    queryKey: ['translations'],
    queryFn: () => [
      {
        id: 'eng_test',
        sourceStatus: 'ready',
        searchStatus: 'ready',
        manifest: {
          title: 'Test',
          books: [{ id: 'JHN', title: 'John', chapters: 3 }],
        },
      },
    ],
    staleTime: Infinity,
  },
  bibleSearchQueryOptions: () => ({
    queryKey: ['test-search'],
    queryFn: () => ({
      total: 1,
      verses: [
        { id: 'JHN/3:2', label: '2', text: 'Example verse', ranges: [] },
      ],
    }),
    staleTime: Infinity,
  }),
}));

afterEach(() => vi.clearAllMocks());

function SwitchTranslation() {
  const change = useSelectTranslation({ bookId: 'JHN', chapter: 3 });
  return createElement(
    'button',
    { onClick: () => change.mutate('eng_other') },
    'Switch',
  );
}

async function renderNavigation(
  initialUrl: string,
  home: ReactNode,
  activeReadingTabId?: string,
  reader?: ReactNode,
) {
  const rootRoute = createRootRoute();
  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => home,
  });
  const readerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/$translation/$book/$chapter',
    validateSearch: (search) => ({
      verses: normalizeVerseSelection(search.verses),
      pericope: normalizeVerseSelection(search.pericope),
      annotation:
        typeof search.annotation === 'string' ? search.annotation : undefined,
    }),
    loader: ({ params }) => ({
      location: { bookId: 'JHN' as const, chapter: 3 },
      translationId: params.translation,
      sources: [
        {
          bookId: 'JHN',
          source: '\\id JHN\n\\c 3\n\\p\n\\v 1 One\n\\v 2 Two\n\\v 3 Three',
        },
      ],
    }),
    component: () => reader ?? createElement(SwitchTranslation),
  });
  const history = createMemoryHistory({ initialEntries: [initialUrl] });
  if (activeReadingTabId) history.replace(initialUrl, { activeReadingTabId });
  const router = createRouter({
    routeTree: rootRoute.addChildren([homeRoute, readerRoute]),
    history,
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  await router.load();
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(Provider, {
          disableParticles: true,
          manifestPath: false,
        }),
        createElement(RouterProvider, { router }),
      ),
    ),
  );
  return {
    router,
    cleanup() {
      root.unmount();
      container.remove();
      client.clear();
    },
  };
}

describe('selection navigation', () => {
  it.each([
    {
      selection: '?verses=JHN%2F3%3A1-JHN%2F3%3A3',
      expected: 'John 3:1-3',
    },
    { selection: '', expected: 'John 4' },
  ])(
    'searches $expected from the translation selector',
    async ({ selection, expected }) => {
      const savedProvider = localStorage.getItem('margins:web-search-provider');
      localStorage.setItem(
        'margins:web-search-provider',
        JSON.stringify('bing'),
      );
      const open = vi.spyOn(window, 'open').mockImplementation(() => null);
      const view = await renderNavigation(
        `/eng_test/JHN/3${selection}`,
        null,
        undefined,
        createElement(
          VerseSelectionProvider,
          null,
          createElement(ReaderTranslationSelect, {
            bookId: 'JHN',
            chapter: 4,
            translationId: 'eng_test',
            title: 'Test',
          }),
        ),
      );
      try {
        await page.getByRole('combobox', { name: 'Translation' }).click();
        const option = page.getByRole('option', { name: 'Search the web' });
        await expect.element(option).toBeVisible();
        const options = document.querySelectorAll('[role="option"]');
        expect(options[options.length - 1]?.textContent).toContain(
          'Search the web',
        );
        if (selection) {
          await option.click();
        } else {
          await userEvent.keyboard('{End}{Enter}');
        }
        expect(open).toHaveBeenCalledWith(
          `https://www.bing.com/search?q=${encodeURIComponent(expected)}`,
          '_blank',
          'noopener,noreferrer',
        );
        expect(view.router.state.location.pathname).toBe('/eng_test/JHN/3');
        await expect.element(option).not.toBeInTheDocument();
      } finally {
        view.cleanup();
        open.mockRestore();
        if (savedProvider === null)
          localStorage.removeItem('margins:web-search-provider');
        else localStorage.setItem('margins:web-search-provider', savedProvider);
      }
    },
  );

  it.each([false, true])(
    'sets the active translation only after a successful switcher selection (failure: %s)',
    async (fails) => {
      const savedTranslation = localStorage.getItem('margins:translation');
      const savedRecent = localStorage.getItem('margins:recent-translations');
      localStorage.setItem('margins:translation', 'eng_asv');
      localStorage.setItem(
        'margins:recent-translations',
        JSON.stringify([{ id: 'eng_other', title: 'Other translation' }]),
      );
      if (fails) fetchManifest.mockRejectedValue(new Error('Unavailable'));
      else
        fetchManifest.mockResolvedValue({
          id: 'eng_other',
          title: 'Other translation',
          books: [{ id: 'JHN', title: 'John', chapters: 3 }],
        });
      fetchSource.mockResolvedValue('\\id JHN\n\\c 3\n\\p \\v 2 Two');
      const view = await renderNavigation(
        '/eng_test/JHN/3',
        null,
        undefined,
        createElement(ReaderTranslationSelect, {
          bookId: 'JHN',
          chapter: 3,
          translationId: 'eng_test',
          title: 'Test',
        }),
      );
      try {
        await page.getByRole('combobox', { name: 'Translation' }).click();
        await page.getByRole('option', { name: 'Other translation' }).click();
        if (fails) {
          await expect
            .element(page.getByText(/This translation is unavailable offline/))
            .toBeVisible();
          expect(localStorage.getItem('margins:translation')).toBe('eng_asv');
        } else {
          await expect
            .poll(() => localStorage.getItem('margins:translation'))
            .toBe('eng_other');
          expect(view.router.state.location.pathname).toBe('/eng_other/JHN/3');
        }
      } finally {
        view.cleanup();
        if (savedTranslation === null)
          localStorage.removeItem('margins:translation');
        else localStorage.setItem('margins:translation', savedTranslation);
        if (savedRecent === null)
          localStorage.removeItem('margins:recent-translations');
        else localStorage.setItem('margins:recent-translations', savedRecent);
      }
    },
  );

  it('only lets a signed-in non-author like and unlike the viewed annotation', async () => {
    const did = 'did:plc:reader';
    const authorDid = 'did:plc:friend';
    const uri = `at://${authorDid}/com.marginsbible.annotation/note`;
    const cid = 'bafyreibfvy6jdg7tr3moh5ke3zq456nqt2p7bmisvhyjy55a2kuqsskcwq';
    const fetchHandler = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ error: 'RecordNotFound' }, { status: 400 }),
      )
      .mockResolvedValueOnce(
        Response.json({ uri: `at://${did}/com.marginsbible.like/key`, cid }),
      );
    authenticatedClient.mockResolvedValue({
      session: { did },
      client: new Client({ did, fetchHandler }),
    });
    const open = (accountDid: string | null) =>
      renderNavigation(
        '/eng_test/JHN/3',
        null,
        undefined,
        createElement(AnnotationView, {
          accountDid,
          annotation: {
            id: uri,
            rkey: 'note',
            uri,
            cid,
            authorDid,
            bookId: 'JHN',
            chapter: 3,
            chapterKeys: ['JHN/3'],
            verses: ['JHN/3:2'],
            comment: 'A shared note',
            createdAt: '2026-10-01T00:00:00.000Z',
            status: 'synced',
            syncError: null,
          },
          onAdd: () => {},
          onClose: () => {},
        }),
      );
    for (const accountDid of [null, authorDid, did]) {
      let view = await open(accountDid);
      try {
        await expect.element(page.getByText('A shared note')).toBeVisible();
        const button = page.getByRole('button', { name: 'Like' });
        if (accountDid !== did) {
          await expect.element(button).not.toBeInTheDocument();
          expect(fetchHandler).not.toHaveBeenCalled();
          continue;
        }
        await button.click();
        await expect.element(button).toHaveAttribute('aria-pressed', 'true');
        const lookup = new URL(fetchHandler.mock.calls[0][0], location.origin);
        expect(lookup.pathname).toBe('/xrpc/com.atproto.repo.getRecord');
        const target = {
          repo: did,
          collection: 'com.marginsbible.like',
          rkey: lookup.searchParams.get('rkey'),
        };
        expect(fetchHandler.mock.calls[1][0]).toBe(
          '/xrpc/com.atproto.repo.putRecord',
        );
        const write = JSON.parse(fetchHandler.mock.calls[1][1].body);
        expect(write).toMatchObject({
          ...target,
          record: {
            $type: target.collection,
            subject: { uri, cid },
            createdAt: expect.any(String),
          },
        });
        view.cleanup();
        fetchHandler
          .mockResolvedValueOnce(
            Response.json({
              uri: `at://${did}/${target.collection}/${target.rkey}`,
              cid,
              value: write.record,
            }),
          )
          .mockResolvedValueOnce(Response.json({}));
        view = await open(accountDid);
        await expect.element(button).toHaveAttribute('aria-pressed', 'true');
        await button.click();
        await expect.element(button).toHaveAttribute('aria-pressed', 'false');
        expect(fetchHandler.mock.calls[3][0]).toBe(
          '/xrpc/com.atproto.repo.deleteRecord',
        );
        expect(JSON.parse(fetchHandler.mock.calls[3][1].body)).toMatchObject(
          target,
        );
        fetchHandler.mockResolvedValueOnce(
          Response.json({ error: 'Forbidden' }, { status: 403 }),
        );
        await button.click();
        await expect
          .element(page.getByText(/load or save your like/))
          .toBeVisible();
        await expect
          .element(page.getByRole('note'))
          .not.toHaveTextContent('save your like');
        await expect.element(button).toHaveAttribute('aria-pressed', 'false');
      } finally {
        view.cleanup();
      }
    }
  });

  it.each([undefined, 'ENG_TEST', 'bad code', 'eng_missing'])(
    'does not show a source translation note for %s',
    async (translation) => {
      fetchManifest.mockRejectedValue(new Error('Translation unavailable'));
      const annotation: AnnotationRecord = {
        id: 'note',
        rkey: 'note',
        uri: null,
        cid: null,
        authorDid: null,
        bookId: 'JHN',
        chapter: 3,
        chapterKeys: ['JHN/3'],
        verses: ['JHN/3:2'],
        comment: 'My note',
        translation,
        createdAt: '2026-10-01T00:00:00.000Z',
        status: 'pending',
        syncError: null,
      };
      const view = await renderNavigation(
        '/eng_test/JHN/3?verses=JHN%2F3%3A2&annotation=note',
        null,
        undefined,
        createElement(AnnotationView, {
          accountDid: null,
          annotation,
          onAdd: () => {},
          onClose: () => {},
        }),
      );
      try {
        await expect.element(page.getByText('My note')).toBeVisible();
        if (translation === 'eng_missing') {
          await expect
            .poll(() => fetchManifest)
            .toHaveBeenCalledWith('eng_missing');
        } else {
          expect(fetchManifest).not.toHaveBeenCalled();
        }
        await expect
          .element(page.getByRole('button', { name: 'View' }))
          .not.toBeInTheDocument();
      } finally {
        view.cleanup();
      }
    },
  );

  it('shows the source translation and switches the current tab while keeping the open annotation', async () => {
    const savedTabs = localStorage.getItem('margins:reading-tabs');
    const savedTranslation = localStorage.getItem('margins:translation');
    localStorage.setItem('margins:translation', 'eng_asv');
    localStorage.removeItem('margins:reading-tabs');
    const tab = createReadingTab('eng_test', {
      bookId: 'JHN',
      chapter: 3,
      verses: 'JHN/3:2',
      annotation: 'note',
    });
    const annotation: AnnotationRecord = {
      id: 'note',
      rkey: 'note',
      uri: null,
      cid: null,
      authorDid: null,
      bookId: 'JHN',
      chapter: 3,
      chapterKeys: ['JHN/3'],
      verses: ['JHN/3:2'],
      comment: 'My note',
      translation: 'ENG_OTHER',
      createdAt: '2026-10-01T00:00:00.000Z',
      status: 'pending',
      syncError: null,
    };
    fetchManifest.mockResolvedValue({
      id: 'eng_other',
      title: 'Other translation',
      books: [{ id: 'JHN', title: 'John', chapters: 3 }],
    });
    fetchSource.mockResolvedValue('\\id JHN\n\\c 3\n\\p \\v 2 Two');
    const view = await renderNavigation(
      '/eng_test/JHN/3?verses=JHN%2F3%3A2&annotation=note',
      null,
      tab.id,
      createElement(AnnotationView, {
        accountDid: null,
        annotation,
        onAdd: () => {},
        onClose: () => {},
      }),
    );
    try {
      await expect
        .element(page.getByText('Annotated from Other translation'))
        .toBeVisible();
      await page.getByRole('button', { name: 'View' }).click();
      await expect
        .poll(() => view.router.state.location.pathname)
        .toBe('/eng_other/JHN/3');
      expect(view.router.state.location.search).toMatchObject({
        verses: 'JHN/3:2',
        annotation: 'note',
      });
      expect(view.router.state.location.state.activeReadingTabId).toBe(tab.id);
      expect(localStorage.getItem('margins:translation')).toBe('eng_asv');
      await expect
        .element(page.getByText('Annotated from Other translation'))
        .not.toBeInTheDocument();
    } finally {
      view.cleanup();
      if (savedTabs === null) localStorage.removeItem('margins:reading-tabs');
      else localStorage.setItem('margins:reading-tabs', savedTabs);
      if (savedTranslation === null)
        localStorage.removeItem('margins:translation');
      else localStorage.setItem('margins:translation', savedTranslation);
    }
  });

  it('opens a search result as a pericope without selecting it', async () => {
    const view = await renderNavigation(
      '/',
      createElement(BibleSearch, {
        initialTranslation: 'eng_test',
        isActive: true,
      }),
    );
    try {
      await page
        .getByRole('textbox', { name: 'Words or quoted phrase' })
        .fill('example');
      await page
        .getByRole('button', { name: 'John 3:2 Example verse' })
        .click();
      await expect
        .poll(() => view.router.state.location.pathname)
        .toBe('/eng_test/JHN/3');
      expect(view.router.state.location.search.pericope).toBe('JHN/3:2');
      expect(view.router.state.location.search.verses).toBeUndefined();
      expect(view.router.state.location.hash).toBe('verse-JHN/3:2');
    } finally {
      view.cleanup();
    }
  });

  it.each([
    ['\\id JHN\n\\c 3\n\\p \\v 1 One \\v 2 Two', 'JHN/3:2', 'JHN/3:2'],
    ['\\id JHN\n\\c 3\n\\p \\v 1 One', 'JHN/3:2', ''],
    [
      '\\id JHN\n\\c 3\n\\p \\v 1 One \\v 2 Two',
      'JHN/3:1-JHN/3:2',
      'JHN/3:1-JHN/3:2',
    ],
  ])(
    'keeps the selected range only when its endpoints exist in the new translation',
    async (source, selection, expected) => {
      fetchManifest.mockResolvedValue({
        id: 'eng_other',
        title: 'Other',
        books: [{ id: 'JHN', title: 'John', chapters: 3 }],
      });
      fetchSource.mockResolvedValue(source);
      const pericope = 'JHN/3:1-JHN/3:3';
      const view = await renderNavigation(
        `/eng_test/JHN/3?verses=${encodeURIComponent(selection)}&pericope=${encodeURIComponent(pericope)}`,
        null,
      );
      try {
        await page.getByRole('button', { name: 'Switch' }).click();
        await expect
          .poll(() => view.router.state.location.pathname)
          .toBe('/eng_other/JHN/3');
        expect(view.router.state.location.search.verses).toBe(expected);
        expect(view.router.state.location.search.pericope).toBe(pericope);
      } finally {
        view.cleanup();
      }
    },
  );

  it('carries the active reading tab scroll position into the new translation', async () => {
    const savedTabs = localStorage.getItem('margins:reading-tabs');
    localStorage.removeItem('margins:reading-tabs');
    const tab = createReadingTab('eng_test', { bookId: 'JHN', chapter: 3 });
    storeReadingTabScrollPosition(
      tab.id,
      tab,
      tab.translationId,
      { bookId: 'JHN', chapter: 2 },
      0.25,
    );
    fetchManifest.mockResolvedValue({
      id: 'eng_other',
      title: 'Other',
      books: [{ id: 'JHN', title: 'John', chapters: 3 }],
    });
    fetchSource.mockResolvedValue('\\id JHN\n\\c 3\n\\p \\v 1 One');
    const view = await renderNavigation('/eng_test/JHN/3', null, tab.id);
    try {
      await page.getByRole('button', { name: 'Switch' }).click();
      await expect
        .poll(() => view.router.state.location.pathname)
        .toBe('/eng_other/JHN/3');
      expect(
        view.router.state.location.state.translationScrollPosition,
      ).toEqual({
        translationId: 'eng_other',
        location: { bookId: 'JHN', chapter: 3 },
        position: { bookId: 'JHN', chapter: 2 },
        scrollProgress: 0.25,
      });
    } finally {
      view.cleanup();
      if (savedTabs === null) localStorage.removeItem('margins:reading-tabs');
      else localStorage.setItem('margins:reading-tabs', savedTabs);
    }
  });
});
