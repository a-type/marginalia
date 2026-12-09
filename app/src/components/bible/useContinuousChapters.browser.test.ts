import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import type { BibleLocation } from '../../lib/bible/location';
import type { TranslationManifest } from '../../lib/bible/source';
import { CHAPTER_BUFFER, useContinuousChapters } from './useContinuousChapters';

const manifest: TranslationManifest = {
  id: 'test',
  title: 'Test',
  books: [
    { id: 'GEN', title: 'Genesis', chapters: 3, source: 'gen.usfm' },
    { id: 'EXO', title: 'Exodus', chapters: 3, source: 'exo.usfm' },
  ],
};

function getExpectedChapterWindow(
  translationManifest: TranslationManifest,
  location: BibleLocation,
) {
  const chapterIds = translationManifest.books.flatMap((book) =>
    Array.from(
      { length: book.chapters },
      (_, index) => `${book.id}/${index + 1}`,
    ),
  );
  const activeIndex = chapterIds.indexOf(
    `${location.bookId}/${location.chapter}`,
  );
  const start = Math.max(0, activeIndex - CHAPTER_BUFFER);
  const end = Math.min(chapterIds.length, activeIndex + CHAPTER_BUFFER + 1);
  return {
    chapterIds: chapterIds.slice(start, end),
    chaptersBefore: start,
    chaptersAfter: chapterIds.length - end,
  };
}

function renderChapters(location: BibleLocation) {
  const client = new QueryClient();
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);

  function Chapters() {
    const { chapters } = useContinuousChapters({
      location,
      manifest,
      sources: manifest.books.map((book) => ({
        bookId: book.id,
        source: 'source',
      })),
      translationId: manifest.id,
      readingPosition: undefined,
    });
    return chapters
      .map((chapter) => `${chapter.bookId}/${chapter.chapter}`)
      .join(',');
  }

  flushSync(() =>
    root.render(
      createElement(QueryClientProvider, { client }, createElement(Chapters)),
    ),
  );
  const result = container.textContent;
  flushSync(() => root.unmount());
  container.remove();
  client.clear();
  return result;
}

describe('continuous chapter buffer', () => {
  it('includes the configured chapter buffer on each side across book boundaries', () => {
    const location = { bookId: 'EXO', chapter: 1 };
    expect(renderChapters(location)).toBe(
      getExpectedChapterWindow(manifest, location).chapterIds.join(','),
    );
  });

  it('stops at the beginning and end of the translation', () => {
    for (const location of [
      { bookId: 'GEN', chapter: 1 },
      { bookId: 'EXO', chapter: 3 },
    ]) {
      expect(renderChapters(location)).toBe(
        getExpectedChapterWindow(manifest, location).chapterIds.join(','),
      );
    }
  });
});

describe('continuous scroll space', () => {
  const longManifest: TranslationManifest = {
    id: 'long-test',
    title: 'Test',
    books: [
      { id: 'GEN', title: 'Genesis', chapters: 8, source: 'gen.usfm' },
      { id: 'EXO', title: 'Exodus', chapters: 8, source: 'exo.usfm' },
    ],
  };

  function renderScrollArea(
    location: BibleLocation,
    options: {
      readingPosition?: BibleLocation;
      scrollProgress?: number;
      chapterHeight?: number;
      sources?: { bookId: string; source: string }[];
      boundedScroll?: boolean;
      manifest?: TranslationManifest;
    } = {},
  ) {
    const readerManifest = options.manifest ?? longManifest;
    const client = new QueryClient();
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    let getPosition: ReturnType<
      typeof useContinuousChapters
    >['getScrollPosition'];
    let goToChapter: ReturnType<typeof useContinuousChapters>['goTo'];

    function Reader() {
      const [boundedScroll, setBoundedScroll] = useState(
        options.boundedScroll ?? false,
      );
      const {
        active,
        initialPositionSettled,
        chapters,
        getSource,
        viewportRef,
        contentRef,
        beforeRef,
        afterRef,
        onScroll,
        startScrubbing,
        finishScrubbing,
        getScrollPosition,
        goTo,
      } = useContinuousChapters({
        location,
        manifest: readerManifest,
        sources:
          options.sources ??
          readerManifest.books.map((book) => ({
            bookId: book.id,
            source: 'source',
          })),
        translationId: readerManifest.id,
        readingPosition: options.readingPosition,
        scrollProgress: options.scrollProgress,
        boundedScroll,
      });
      getPosition = getScrollPosition;
      goToChapter = goTo;
      return createElement(
        'div',
        null,
        createElement('button', {
          'data-action': 'toggle-bounded',
          onClick: () => setBoundedScroll(!boundedScroll),
        }),
        createElement('button', {
          'data-action': 'start',
          onClick: () => startScrubbing(1),
        }),
        createElement('button', {
          'data-action': 'finish',
          onClick: () => finishScrubbing(1),
        }),
        createElement(
          'div',
          {
            'data-test-reader-viewport': '',
            'data-initial-position-settled': initialPositionSettled,
            ref: viewportRef,
            'data-active': `${active.bookId}/${active.chapter}`,
            onScroll,
            style: { height: 150, overflowY: 'auto' },
          },
          createElement(
            'div',
            { ref: contentRef },
            createElement('div', { ref: beforeRef, 'data-buffer': 'before' }),
            ...chapters.map((chapter) => {
              const loaded = getSource(chapter.bookId).data !== undefined;
              return createElement('section', {
                key: `${chapter.bookId}/${chapter.chapter}`,
                'data-reader-chapter': `${chapter.bookId}/${chapter.chapter}`,
                'data-reader-chapter-loaded': loaded,
                style: { height: loaded ? (options.chapterHeight ?? 240) : 20 },
              });
            }),
            createElement('div', { ref: afterRef, 'data-buffer': 'after' }),
          ),
        ),
      );
    }

    flushSync(() =>
      root.render(
        createElement(QueryClientProvider, { client }, createElement(Reader)),
      ),
    );
    const viewport = container.querySelector<HTMLElement>(
      '[data-test-reader-viewport]',
    )!;
    return {
      viewport,
      getPosition() {
        return getPosition();
      },
      goTo(chapter: BibleLocation) {
        flushSync(() => goToChapter(chapter));
      },
      toggleBounded() {
        flushSync(() =>
          container
            .querySelector<HTMLButtonElement>('[data-action="toggle-bounded"]')!
            .click(),
        );
      },
      get before() {
        return container.querySelector<HTMLElement>('[data-buffer="before"]')!;
      },
      get after() {
        return container.querySelector<HTMLElement>('[data-buffer="after"]')!;
      },
      startScrubbing() {
        flushSync(() =>
          container
            .querySelector<HTMLButtonElement>('[data-action="start"]')!
            .click(),
        );
      },
      finishScrubbing() {
        flushSync(() =>
          container
            .querySelector<HTMLButtonElement>('[data-action="finish"]')!
            .click(),
        );
      },
      loadBook(bookId: string) {
        client.setQueryData(
          ['reader-book-source', readerManifest.id, bookId],
          'source',
        );
      },
      cleanup() {
        flushSync(() => root.unmount());
        container.remove();
        client.clear();
      },
    };
  }

  it('removes millions of pixels of estimated space without moving the reading position in either direction', async () => {
    const reader = renderScrollArea(
      { bookId: 'EXO', chapter: 1 },
      {
        manifest: {
          ...longManifest,
          books: longManifest.books.map((book) => ({
            ...book,
            chapters: 1000,
          })),
        },
        chapterHeight: 2000,
        scrollProgress: 0.25,
      },
    );
    try {
      const position = reader.getPosition();
      expect(reader.viewport.scrollHeight).toBeGreaterThan(3_000_000);
      reader.toggleBounded();
      await vi.waitFor(() => {
        expect(reader.viewport.scrollHeight).toBeLessThan(20_000);
        expect(reader.before.getBoundingClientRect().height).toBe(0);
        expect(reader.after.getBoundingClientRect().height).toBe(0);
        expect(reader.getPosition()).toEqual(position);
      });

      reader.toggleBounded();
      await vi.waitFor(() => {
        expect(reader.viewport.scrollHeight).toBeGreaterThan(3_000_000);
        expect(reader.getPosition()).toEqual(position);
      });
    } finally {
      reader.cleanup();
    }
  });

  it('keeps bounded scrolling continuous across chapter windows and allows distant navigation', async () => {
    const reader = renderScrollArea(
      { bookId: 'GEN', chapter: 8 },
      { boundedScroll: true },
    );
    try {
      for (const id of ['EXO/2', 'GEN/8']) {
        const target = reader.viewport.querySelector<HTMLElement>(
          `[data-reader-chapter="${id}"]`,
        )!;
        reader.viewport.scrollTop +=
          target.getBoundingClientRect().top -
          reader.viewport.getBoundingClientRect().top;
        reader.viewport.dispatchEvent(new Event('scroll'));
        await vi.waitFor(() => {
          expect(reader.viewport.dataset.active).toBe(id);
          expect(reader.getPosition()?.position).toEqual(
            id === 'EXO/2'
              ? { bookId: 'EXO', chapter: 2 }
              : { bookId: 'GEN', chapter: 8 },
          );
          expect(reader.viewport.scrollHeight).toBeLessThanOrEqual(7 * 240);
          expect(reader.before.getBoundingClientRect().height).toBe(0);
          expect(reader.after.getBoundingClientRect().height).toBe(0);
        });
      }

      reader.goTo({ bookId: 'GEN', chapter: 1 });
      await vi.waitFor(() => {
        expect(reader.getPosition()?.position).toEqual({
          bookId: 'GEN',
          chapter: 1,
        });
        expect(reader.viewport.scrollTop).toBe(0);
      });
    } finally {
      reader.cleanup();
    }
  });

  it('scrubs only the local chapter window in bounded mode instead of jumping to translation endpoints', async () => {
    const reader = renderScrollArea(
      { bookId: 'EXO', chapter: 1 },
      { boundedScroll: true },
    );
    try {
      reader.startScrubbing();
      reader.viewport.scrollTop = 0;
      reader.finishScrubbing();
      await vi.waitFor(() =>
        expect(reader.viewport.dataset.active).toBe('GEN/6'),
      );

      const last = reader.viewport.querySelector<HTMLElement>(
        '[data-reader-chapter]:last-of-type',
      )!;
      const expected = last.dataset.readerChapter;
      reader.startScrubbing();
      reader.viewport.scrollTop = reader.viewport.scrollHeight;
      reader.finishScrubbing();
      await vi.waitFor(() =>
        expect(reader.viewport.dataset.active).toBe(expected),
      );
      expect(expected).not.toBe('EXO/8');
    } finally {
      reader.cleanup();
    }
  });

  it('estimates space on both sides and stops at translation boundaries', () => {
    for (const location of [
      { bookId: 'GEN', chapter: 1 },
      { bookId: 'EXO', chapter: 1 },
      { bookId: 'EXO', chapter: 8 },
    ] as const) {
      const { chaptersBefore, chaptersAfter } = getExpectedChapterWindow(
        longManifest,
        location,
      );
      const reader = renderScrollArea(location);
      try {
        expect(reader.before.getBoundingClientRect().height).toBe(
          chaptersBefore * 240,
        );
        expect(reader.after.getBoundingClientRect().height).toBe(
          chaptersAfter * 240,
        );
      } finally {
        reader.cleanup();
      }
    }
  });

  it('loads the chapter reached by jumping into either estimated buffer', async () => {
    const reader = renderScrollArea({ bookId: 'EXO', chapter: 1 });
    try {
      const chapterIds = longManifest.books.flatMap((book) =>
        Array.from(
          { length: book.chapters },
          (_, index) => `${book.id}/${index + 1}`,
        ),
      );
      const window = getExpectedChapterWindow(longManifest, {
        bookId: 'EXO',
        chapter: 1,
      });
      const jumpTo = (buffer: HTMLElement, offset: number) => {
        reader.viewport.scrollTop +=
          buffer.getBoundingClientRect().top -
          reader.viewport.getBoundingClientRect().top +
          offset;
        reader.viewport.dispatchEvent(new Event('scroll'));
      };
      jumpTo(reader.after, 3.5 * 240);
      await vi.waitFor(() =>
        expect(reader.viewport.dataset.active).toBe(
          chapterIds[
            window.chaptersBefore + window.chapterIds.length + Math.floor(3.5)
          ],
        ),
      );
      expect(reader.viewport.scrollTop).toBeGreaterThan(0);

      jumpTo(reader.before, 1.5 * 240);
      await vi.waitFor(() =>
        expect(reader.viewport.dataset.active).toBe('GEN/2'),
      );
      const active = reader.viewport.querySelector<HTMLElement>(
        '[data-reader-chapter="GEN/2"]',
      )!;
      expect(
        reader.viewport.getBoundingClientRect().top -
          active.getBoundingClientRect().top,
      ).toBeCloseTo(120, 0);
    } finally {
      reader.cleanup();
    }
  });

  it('updates estimates after chapter resizing without moving the visible chapter', async () => {
    const reader = renderScrollArea({ bookId: 'EXO', chapter: 1 });
    try {
      const expectedWindow = getExpectedChapterWindow(longManifest, {
        bookId: 'EXO',
        chapter: 1,
      });
      const { chaptersBefore, chaptersAfter } = expectedWindow;
      const averageHeight =
        ((expectedWindow.chapterIds.length - 1) * 240 + 480) /
        expectedWindow.chapterIds.length;
      const active = reader.viewport.querySelector<HTMLElement>(
        '[data-reader-chapter="EXO/1"]',
      )!;
      const later = reader.viewport.querySelector<HTMLElement>(
        '[data-reader-chapter="EXO/3"]',
      )!;
      const top = active.getBoundingClientRect().top;
      later.style.height = '480px';
      await vi.waitFor(() =>
        expect(reader.before.getBoundingClientRect().height).toBeCloseTo(
          chaptersBefore * averageHeight,
          1,
        ),
      );
      expect(reader.after.getBoundingClientRect().height).toBeCloseTo(
        chaptersAfter * averageHeight,
        1,
      );
      expect(active.getBoundingClientRect().top).toBeCloseTo(top, 0);
    } finally {
      reader.cleanup();
    }
  });

  it('waits for a restored chapter and preserves it while earlier content loads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    const reader = renderScrollArea(
      { bookId: 'GEN', chapter: 1 },
      { readingPosition: { bookId: 'EXO', chapter: 2 }, sources: [] },
    );
    const target = reader.viewport.querySelector<HTMLElement>(
      '[data-reader-chapter="EXO/2"]',
    )!;

    try {
      expect(target.dataset.readerChapterLoaded).toBe('false');
      expect(reader.viewport.dataset.initialPositionSettled).toBe('false');

      reader.loadBook('EXO');
      await vi.waitFor(() => {
        expect(target.dataset.readerChapterLoaded).toBe('true');
        expect(reader.viewport.dataset.initialPositionSettled).toBe('true');
        expect(
          target.getBoundingClientRect().top -
            reader.viewport.getBoundingClientRect().top,
        ).toBeCloseTo(0, 0);
      });

      const targetTop = target.getBoundingClientRect().top;
      reader.loadBook('GEN');
      await vi.waitFor(() =>
        expect(target.getBoundingClientRect().top).toBeCloseTo(targetTop, 0),
      );
    } finally {
      reader.cleanup();
      vi.unstubAllGlobals();
    }
  });

  it('restores relative chapter progress at a different chapter height', () => {
    const first = renderScrollArea(
      { bookId: 'EXO', chapter: 1 },
      { scrollProgress: 0.25 },
    );
    try {
      expect(first.getPosition()?.scrollProgress).toBeCloseTo(0.25, 2);
      const restored = renderScrollArea(
        { bookId: 'EXO', chapter: 1 },
        {
          scrollProgress: first.getPosition()?.scrollProgress,
          chapterHeight: 480,
        },
      );
      try {
        const chapter = restored.viewport.querySelector<HTMLElement>(
          '[data-reader-chapter="EXO/1"]',
        )!;
        expect(
          restored.viewport.getBoundingClientRect().top -
            chapter.getBoundingClientRect().top,
        ).toBeCloseTo(120, 0);
      } finally {
        restored.cleanup();
      }
    } finally {
      first.cleanup();
    }
  });

  it('does not expose a position while the scrollbar is being dragged', () => {
    const reader = renderScrollArea({ bookId: 'EXO', chapter: 1 });
    try {
      expect(reader.getPosition()).toBeDefined();
      reader.startScrubbing();
      expect(reader.getPosition()).toBeUndefined();
      reader.finishScrubbing();
      expect(reader.getPosition()).toBeDefined();
    } finally {
      reader.cleanup();
    }
  });

  it('aligns the selected chapter after scrubbing within and outside the window', async () => {
    const reader = renderScrollArea({ bookId: 'EXO', chapter: 1 });
    try {
      const expectAtTop = async (id: string) => {
        await vi.waitFor(() => {
          expect(reader.viewport.dataset.active).toBe(id);
          const chapter = reader.viewport.querySelector<HTMLElement>(
            `[data-reader-chapter="${id}"]`,
          )!;
          expect(
            chapter.getBoundingClientRect().top -
              reader.viewport.getBoundingClientRect().top,
          ).toBeCloseTo(0, 0);
        });
      };
      const scrubToLoaded = (id: string) => {
        reader.startScrubbing();
        const chapter = reader.viewport.querySelector<HTMLElement>(
          `[data-reader-chapter="${id}"]`,
        )!;
        reader.viewport.scrollTop +=
          chapter.getBoundingClientRect().top -
          reader.viewport.getBoundingClientRect().top +
          80;
        reader.finishScrubbing();
      };

      scrubToLoaded('EXO/1');
      await expectAtTop('EXO/1');
      scrubToLoaded('EXO/2');
      await expectAtTop('EXO/2');

      reader.startScrubbing();
      reader.viewport.scrollTop +=
        reader.after.getBoundingClientRect().top -
        reader.viewport.getBoundingClientRect().top +
        2.5 * 240;
      reader.finishScrubbing();
      await expectAtTop(`EXO/${CHAPTER_BUFFER + 5}`);

      const last = reader.viewport.querySelector<HTMLElement>(
        '[data-reader-chapter="EXO/8"]',
      )!;
      last.style.height = '40px';
      await vi.waitFor(() =>
        expect(reader.after.getBoundingClientRect().height).toBe(110),
      );
      scrubToLoaded('EXO/8');
      await expectAtTop('EXO/8');
    } finally {
      reader.cleanup();
    }
  });
});
