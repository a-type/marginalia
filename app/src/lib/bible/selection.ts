import type { TranslationManifest } from './manifests';
import type { VerseId } from './verse';
import { isValidVerseId, parseVerseId } from './verse';

export interface VerseRange {
  start: VerseId;
  end: VerseId;
}

export function parseVerseSelection(value: unknown): VerseRange[] {
  if (typeof value !== 'string') return [];
  return value.split(',').flatMap((part) => {
    const match =
      /^([^/:,]+\/[1-9]\d*:[1-9]\d*)(?:\s*-\s*([^/:,]+\/[1-9]\d*:[1-9]\d*))?$/.exec(
        part.trim(),
      );
    if (!match) return [];
    const start = match[1];
    const end = match[2] ? match[2] : start;
    if (!isValidVerseId(start) || !isValidVerseId(end)) return [];
    for (const id of [start, end]) {
      const { chapter, verse } = parseVerseId(id);
      if (!Number.isSafeInteger(chapter) || !Number.isSafeInteger(verse))
        return [];
    }
    return [{ start, end }];
  });
}

export function normalizeVerseSelection(value: unknown): string {
  return parseVerseSelection(value)
    .map(({ start, end }) => (start === end ? start : `${start}-${end}`))
    .join(',');
}

export function selectionBookRanges(value: unknown) {
  const ranges = parseVerseSelection(value).map(({ start, end }) => ({
    start: parseVerseId(start).bookId,
    end: parseVerseId(end).bookId,
  }));
  return ranges
    .filter(
      (range, index) =>
        ranges.findIndex(
          (other) => other.start === range.start && other.end === range.end,
        ) === index,
    )
    .sort(
      (left, right) =>
        left.start.localeCompare(right.start) ||
        left.end.localeCompare(right.end),
    );
}

export function selectionBookIds(
  ranges: ReturnType<typeof selectionBookRanges>,
  bookId: string,
  manifest: TranslationManifest,
): string[] {
  const books = manifest.books;
  const included = new Set([bookId]);
  for (const { start, end } of ranges) {
    const first = books.findIndex((book) => book.id === start);
    const last = books.findIndex((book) => book.id === end);
    if (first < 0 || last < first) continue;
    for (const book of books.slice(first, last + 1)) included.add(book.id);
  }
  return books.filter((book) => included.has(book.id)).map((book) => book.id);
}

export function resolveVerseSelection(
  value: unknown,
  availableVerses: readonly VerseId[],
): VerseId[] {
  const verses = availableVerses.map((id) => ({ id, ...parseVerseId(id) }));
  const bookOrder = [...new Set(verses.map((verse) => verse.bookId))];
  const chapters = new Set(
    verses.map(({ bookId, chapter }) => `${bookId}/${chapter}`),
  );
  const compare = (
    left: { bookId: string; chapter: number; verse: number },
    right: { bookId: string; chapter: number; verse: number },
  ) =>
    bookOrder.indexOf(left.bookId) - bookOrder.indexOf(right.bookId) ||
    left.chapter - right.chapter ||
    left.verse - right.verse;
  const ranges = parseVerseSelection(value).flatMap(({ start, end }) => {
    const first = parseVerseId(start);
    const last = parseVerseId(end);
    return chapters.has(`${first.bookId}/${first.chapter}`) &&
      chapters.has(`${last.bookId}/${last.chapter}`) &&
      compare(first, last) <= 0
      ? [{ start: first, end: last }]
      : [];
  });
  return verses
    .filter((verse) =>
      ranges.some(
        ({ start, end }) =>
          compare(verse, start) >= 0 && compare(verse, end) <= 0,
      ),
    )
    .sort(compare)
    .map(({ id }) => id);
}

export function formatVerseRanges(
  verses: readonly VerseId[],
  availableVerses: readonly VerseId[],
  manifest: TranslationManifest,
): string {
  const positions = new Map(availableVerses.map((id, index) => [id, index]));
  const ranges: VerseId[][] = [];

  for (const verse of verses) {
    const previous = ranges.at(-1)?.at(-1);
    if (
      previous &&
      positions.get(verse) === (positions.get(previous) ?? -2) + 1
    ) {
      ranges.at(-1)!.push(verse);
    } else {
      ranges.push([verse]);
    }
  }

  const formatVerse = (verseId: VerseId) => {
    const verse = parseVerseId(verseId);
    const title =
      manifest.books.find((book) => book.id === verse.bookId)?.title ??
      verse.bookId;
    return `${title} ${verse.chapter}:${verse.verse}`;
  };

  return ranges
    .map(([start, ...rest]) => {
      const end = rest.at(-1);
      if (!end) return formatVerse(start);
      const first = parseVerseId(start);
      const last = parseVerseId(end);
      if (first.bookId !== last.bookId) {
        return `${formatVerse(start)}-${formatVerse(end)}`;
      }
      const book =
        manifest.books.find((entry) => entry.id === first.bookId)?.title ??
        first.bookId;
      return first.chapter === last.chapter
        ? `${book} ${first.chapter}:${first.verse}-${last.verse}`
        : `${book} ${first.chapter}:${first.verse}-${last.chapter}:${last.verse}`;
    })
    .join(', ');
}

export function getDiscontinuousVerseLinks(
  verses: readonly VerseId[],
  availableVerses: readonly VerseId[],
  manifest: TranslationManifest,
): Map<VerseId, VerseId> {
  const positions = new Map(availableVerses.map((id, index) => [id, index]));
  const links = new Map<VerseId, VerseId>();
  for (let i = 0; i < verses.length - 1; i++) {
    const current = verses[i];
    const next = verses[i + 1];
    const currentIndex = positions.get(current)!;
    const nextIndex = positions.get(next)!;
    const currentBook = parseVerseId(current).bookId;
    const nextBook = parseVerseId(next).bookId;
    const adjacentBooks =
      currentBook === nextBook ||
      manifest.books.findIndex((book) => book.id === nextBook) ===
        manifest.books.findIndex((book) => book.id === currentBook) + 1;
    if (!adjacentBooks || nextIndex !== currentIndex + 1)
      links.set(current, next);
  }
  return links;
}
