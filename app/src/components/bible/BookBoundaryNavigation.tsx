import { Box, Button, Icon } from '@a-type/ui';
import { getRouteApi } from '@tanstack/react-router';

import type { BibleLocation } from '../../lib/bible/location';

const readerRoute = getRouteApi('/$translation/$book/$chapter');

export function BookBoundaryNavigation({
  chapter,
  direction,
  goTo,
  className,
}: {
  chapter: BibleLocation;
  direction: -1 | 1;
  goTo: (location: BibleLocation) => void;
  className?: string;
}) {
  const { manifest, translationId, location } = readerRoute.useLoaderData();
  const navigate = readerRoute.useNavigate();
  const index = manifest.books.findIndex((book) => book.id === chapter.bookId);
  const currentBook = manifest.books[index];
  if (
    !currentBook ||
    chapter.chapter !== (direction === -1 ? 1 : currentBook.chapters)
  )
    return null;
  const book = manifest.books[index + direction];
  if (!book) return null;

  return (
    <Box p="md" layout="center center" className={className}>
      <Button
        onClick={() =>
          void navigate({
            params: {
              translation: translationId,
              book: book.id,
              chapter: '1',
            },
            search: (previous) => ({
              ...(previous.pericope ? { pericope: previous.pericope } : {}),
            }),
            state: (previous) => ({
              ...previous,
              readingPosition: undefined,
              translationScrollPosition: undefined,
            }),
            resetScroll: false,
          }).then(() => {
            if (location.bookId === book.id && location.chapter === 1)
              goTo({ bookId: book.id, chapter: 1 });
          })
        }
      >
        <Icon name={direction === -1 ? 'arrowUp' : 'arrowDown'} />
        {book.title}
      </Button>
    </Box>
  );
}
