import { getRouteApi } from '@tanstack/react-router';
import { createContext, use, type ReactNode } from 'react';

import { extractVerses } from '../../lib/bible/search';
import {
  getDiscontinuousVerseLinks,
  resolveVerseSelection,
} from '../../lib/bible/selection';
import type { VerseId } from '../../lib/bible/verse';

const readerRoute = getRouteApi('/$translation/$book/$chapter');
const PericopeContext = createContext<readonly VerseId[]>([]);
const PericopeLinksContext = createContext<ReadonlyMap<VerseId, VerseId>>(
  new Map(),
);
export const PericopeNavigationContext = createContext<
  ((verse: VerseId) => void) | undefined
>(undefined);

export function PericopeProvider({
  pericope,
  children,
}: {
  pericope: string | undefined;
  children: ReactNode;
}) {
  const { manifest, sources } = readerRoute.useLoaderData();
  const availableVerses = pericope
    ? sources.flatMap((entry) =>
        extractVerses(entry.source, entry.bookId).map((verse) => verse.id),
      )
    : [];
  const verses = resolveVerseSelection(pericope, availableVerses);
  const links = getDiscontinuousVerseLinks(verses, availableVerses, manifest);
  return (
    <PericopeContext value={verses}>
      <PericopeLinksContext value={links}>{children}</PericopeLinksContext>
    </PericopeContext>
  );
}

export function useNextPericopeVerse(verse: VerseId) {
  return use(PericopeLinksContext).get(verse);
}

export function usePericopeVerseIds() {
  return use(PericopeContext);
}
