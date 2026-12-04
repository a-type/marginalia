import { bookNames } from './bible/book-names';
import type { BookId, VerseId } from './bible/verse';
import { parseVerseId } from './bible/verse';

export const webSearchProviders = {
  google: { label: 'Google', url: 'https://www.google.com/search?q=' },
  bing: { label: 'Bing', url: 'https://www.bing.com/search?q=' },
  duckduckgo: { label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  ecosia: { label: 'Ecosia', url: 'https://www.ecosia.org/search?q=' },
  yahoo: { label: 'Yahoo', url: 'https://search.yahoo.com/search?p=' },
} as const;

export type WebSearchProviderId = keyof typeof webSearchProviders;

export const webSearchProviderStorageKey = 'margins:web-search-provider';
export const defaultWebSearchProvider: WebSearchProviderId = 'google';

export function isWebSearchProviderId(
  value: unknown,
): value is WebSearchProviderId {
  return typeof value === 'string' && value in webSearchProviders;
}

export function formatVerseReference(verseId: VerseId) {
  const { bookId, chapter, verse } = parseVerseId(verseId);
  return `${formatChapterReference(bookId, chapter)}:${verse}`;
}

export function formatChapterReference(bookId: BookId, chapter: number) {
  return `${bookNames[bookId]?.[0] ?? bookId} ${chapter}`;
}

/** Formats the first contiguous run of verses, e.g. "Genesis 1:1-5". */
export function formatVerseSelectionReference(verseIds: readonly VerseId[]) {
  const first = parseVerseId(verseIds[0]);
  let end = first.verse;
  for (const id of verseIds.slice(1)) {
    const next = parseVerseId(id);
    if (
      next.bookId !== first.bookId ||
      next.chapter !== first.chapter ||
      next.verse !== end + 1
    ) {
      break;
    }
    end = next.verse;
  }
  const reference = formatVerseReference(verseIds[0]);
  return end === first.verse ? reference : `${reference}-${end}`;
}

export function getVerseWebSearchUrl(
  verseIds: readonly VerseId[],
  provider: WebSearchProviderId,
) {
  return (
    webSearchProviders[provider].url +
    encodeURIComponent(formatVerseSelectionReference(verseIds))
  );
}

export function getChapterWebSearchUrl(
  bookId: BookId,
  chapter: number,
  provider: WebSearchProviderId,
) {
  return (
    webSearchProviders[provider].url +
    encodeURIComponent(formatChapterReference(bookId, chapter))
  );
}
