import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';

import {
  listFollowingAnnotationsPage,
  listRecommendedAnnotationsPage,
} from '../../lib/annotations/functions';
import { profilesForDidsQueryOptions } from '../../queries/social';
import { translationBookVersesQueryOptions } from '../../queries/translations';
import { getScrollRestorationKey } from '../../scrollRestoration';
import { SocialFeed } from './SocialFeed';

vi.mock('../../lib/annotations/functions', () => ({
  listFollowingAnnotationsPage: vi.fn(),
  listRecommendedAnnotationsPage: vi.fn(),
}));

it('shows recommendations without a Following tab when signed out', async () => {
  vi.mocked(listRecommendedAnnotationsPage).mockResolvedValue({
    annotations: [],
  });
  const client = new QueryClient();
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  try {
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(SocialFeed, { translationId: 'eng_asv' }),
      ),
    );
    await expect.element(page.getByText('No annotations yet.')).toBeVisible();
    await expect.element(page.getByRole('tablist')).not.toBeInTheDocument();
    expect(listFollowingAnnotationsPage).not.toHaveBeenCalled();
  } finally {
    root.unmount();
    container.remove();
    client.clear();
    vi.clearAllMocks();
  }
});

it('opens a whole feed item and restores loaded pages and scroll position on return', async () => {
  const accountDid = 'did:plc:reader';
  const authorDid = 'did:plc:friend';
  const firstId = `at://${authorDid}/com.marginsbible.annotation/first`;
  const secondId = `at://${authorDid}/com.marginsbible.annotation/second`;
  const translationId = 'eng_asv';
  const annotation = {
    id: firstId,
    uri: firstId,
    authorDid,
    rkey: 'first',
    cid: null,
    bookId: 'JHN',
    chapter: 3,
    chapterKeys: ['JHN/3'],
    verses: ['JHN/3:1', 'JHN/3:2'],
    comment: 'A long observation. '.repeat(30),
    createdAt: '2026-10-29T12:00:00Z',
    status: 'synced',
    syncError: null,
  } satisfies Awaited<
    ReturnType<typeof listFollowingAnnotationsPage>
  >['annotations'][number];
  vi.mocked(listFollowingAnnotationsPage).mockResolvedValue({
    annotations: [],
  });
  const loadPage = vi.mocked(listRecommendedAnnotationsPage);
  loadPage.mockImplementation(async ({ data }) =>
    data.cursor
      ? {
          annotations: [
            {
              ...annotation,
              id: secondId,
              uri: secondId,
              comment: 'Earlier observation.',
            },
          ],
        }
      : { annotations: [annotation], cursor: 'next' },
  );
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, gcTime: 50 } },
  });
  client.setQueryData(profilesForDidsQueryOptions([authorDid]).queryKey, [
    {
      authorDid,
      handle: 'friend.example',
      avatar:
        'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      uri: `at://${authorDid}/com.marginsbible.profile/self`,
      cid: null,
      displayName: null,
      description: null,
      createdAt: annotation.createdAt,
    },
  ]);
  client.setQueryData(
    translationBookVersesQueryOptions(translationId, 'JHN').queryKey,
    {
      available: true,
      title: 'ASV',
      language: 'en',
      verses: [
        {
          id: 'JHN/3:1',
          label: '1',
          text: 'First verse in the current translation. '.repeat(25),
        },
        {
          id: 'JHN/3:2',
          label: '2',
          text: 'Second verse in the current translation.',
        },
      ],
    },
  );
  const rootRoute = createRootRoute();
  const feedRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () =>
      createElement(
        'div',
        {
          'data-scroll-restoration-id': 'home',
          style: { height: '120px', overflow: 'auto' },
        },
        createElement(SocialFeed, { accountDid, translationId }),
      ),
  });
  const readerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/$translation/$book/$chapter',
    component: () =>
      createElement(
        'button',
        {
          onClick: () =>
            void router.navigate({
              to: '/',
              state: { skipHomeRestore: true },
            }),
        },
        'Return home',
      ),
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([feedRoute, readerRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    scrollRestoration: true,
    getScrollRestorationKey,
  });
  vi.spyOn(router, 'startViewTransition').mockImplementation((update) =>
    update(),
  );

  const storageKeys = ['margins:reading-tabs', 'margins:visited-before'];
  const storageValues = storageKeys.map((key) => localStorage.getItem(key));
  const container = document.createElement('div');
  container.style.width = '300px';
  document.body.append(container);
  const root = createRoot(container);
  try {
    await router.load();
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(RouterProvider, { router }),
      ),
    );
    await expect.element(page.getByText('@friend.example')).toBeVisible();
    expect(listFollowingAnnotationsPage).not.toHaveBeenCalled();
    await page.getByRole('tab', { name: 'Following' }).click();
    await expect
      .element(page.getByText('No annotations from people you follow yet.'))
      .toBeVisible();
    await page.getByRole('tab', { name: 'Recommended' }).click();
    await expect.element(page.getByText('@friend.example')).toBeVisible();
    await expect
      .poll(() => container.querySelector('article img')?.getAttribute('src'))
      .toMatch(/^data:image/);
    await expect
      .element(page.getByText(/Second verse in the current translation/))
      .toBeVisible();
    await expect.element(page.getByText(/A long observation/)).toBeVisible();
    expect(container.querySelector('article')?.textContent).not.toContain(
      'Open in context',
    );
    const postAction = container.querySelector('article button')!;
    expect(getComputedStyle(postAction).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)',
    );
    expect(getComputedStyle(postAction).borderStyle).toBe('none');
    const excerpts = container.querySelectorAll<HTMLElement>(
      'article blockquote, article p',
    );
    expect(excerpts).toHaveLength(2);
    for (const excerpt of excerpts) {
      expect(getComputedStyle(excerpt).webkitLineClamp).toBe('2');
      expect(excerpt.scrollHeight).toBeGreaterThan(excerpt.clientHeight);
    }
    const author = container.querySelector('article header')!;
    const authorRect = author.getBoundingClientRect();
    expect(
      document
        .elementFromPoint(
          authorRect.left + authorRect.width / 2,
          authorRect.top + authorRect.height / 2,
        )
        ?.closest('button')
        ?.getAttribute('aria-label'),
    ).toBe('Open in context: annotation by @friend.example');

    await page.getByRole('button', { name: 'Load more annotations' }).click();
    await expect.element(page.getByText('Earlier observation.')).toBeVisible();
    expect(loadPage).toHaveBeenLastCalledWith({ data: { cursor: 'next' } });
    await expect
      .element(page.getByRole('button', { name: 'Load more annotations' }))
      .not.toBeInTheDocument();

    const scrollArea = container.querySelector<HTMLElement>(
      '[data-scroll-restoration-id="home"]',
    )!;
    scrollArea.scrollTop = scrollArea.scrollHeight;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const scrollTop = scrollArea.scrollTop;
    expect(scrollTop).toBeGreaterThan(0);

    const excerpt = page.getByText('Earlier observation.').element();
    const rect = excerpt.getBoundingClientRect();
    const hit = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    expect(hit?.closest('button')?.getAttribute('aria-label')).toBe(
      'Open in context: annotation by @friend.example',
    );
    (hit as HTMLElement).click();
    await expect.element(page.getByText('Return home')).toBeVisible();
    expect(router.state.location.pathname).toBe('/eng_asv/JHN/3');
    expect(router.state.location.search).toMatchObject({
      verses: 'JHN/3:1,JHN/3:2',
      annotation: secondId,
    });
    expect(router.state.location.state.activeReadingTabId).toBeTruthy();

    await new Promise((resolve) => setTimeout(resolve, 150));
    await page.getByRole('button', { name: 'Return home' }).click();
    await expect.element(page.getByText('Earlier observation.')).toBeVisible();
    await expect
      .poll(
        () =>
          container.querySelector<HTMLElement>(
            '[data-scroll-restoration-id="home"]',
          )?.scrollTop,
      )
      .toBe(scrollTop);
    expect(loadPage).toHaveBeenCalledTimes(2);
    const firstPost = page
      .getByRole('button', { name: /Open in context/ })
      .first()
      .element() as HTMLButtonElement;
    firstPost.focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByText('Return home')).toBeVisible();
    expect(router.state.location.search).toMatchObject({
      annotation: firstId,
    });
  } finally {
    root.unmount();
    container.remove();
    client.clear();
    storageKeys.forEach((key, index) => {
      const value = storageValues[index];
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
  }
});
