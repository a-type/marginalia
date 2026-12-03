import { Button, clsx, Icon, Text, toast } from '@a-type/ui';
import { useDbClient, useLiveQuery } from '@tanstack/react-db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';

import { m } from '#/paraglide/messages';
import { extractVerses } from '../../lib/bible/search';
import { formatVerseRanges } from '../../lib/bible/selection';
import type { VerseId } from '../../lib/bible/verse';
import { getHighlightCollections } from '../../lib/highlights/collections';
import { requestHighlightSync } from '../../lib/highlights/sync';
import { toggleHighlight } from '../../lib/highlights/toggle';
import { getVerseWebSearchUrl } from '../../lib/webSearch';
import { useWebSearchProvider } from '../../lib/useWebSearchProvider';
import { currentUserDidQueryOptions } from '../../queries/user';
import { InterlinearDialog } from '../bible/interlinear/InterlinearDialog';
import { annotationPaneActions } from './annotationPaneState';
import {
  useIsAnnotationPaneActive,
  usePrimarySelectedVerseId,
  useSetSelectedVerseId,
} from './annotationPaneStore';
import cls from './AnnotationToolbar.module.css';
import { useSelectedVerseIds } from './VerseSelection';

const readerRoute = getRouteApi('/$translation/$book/$chapter');

export function AnnotationToolbar({ className }: { className?: string }) {
  const selectedVerse = usePrimarySelectedVerseId();
  const selectedVerses = useSelectedVerseIds();
  const setSelectedVerse = useSetSelectedVerseId();
  const paneOpen = useIsAnnotationPaneActive();
  const { manifest, sources } = readerRoute.useLoaderData();

  if (!selectedVerse || paneOpen) return null;

  const verses = sources.flatMap((entry) =>
    extractVerses(entry.source, entry.bookId),
  );
  const selectedVerseIds = new Set(selectedVerses);
  const shareData = {
    text: verses
      .filter((verse) => selectedVerseIds.has(verse.id))
      .map((verse) => verse.text)
      .join(' '),
    title: formatVerseRanges(
      selectedVerses,
      verses.map((verse) => verse.id),
      manifest,
    ),
    url: '',
  } satisfies ShareData;
  const share = async () => {
    try {
      await navigator.share(shareData);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        toast.error(m.annotation_share_error());
      }
    }
  };

  return (
    <div className={clsx(cls.toolbar, className)}>
      <Button
        size="small"
        emphasis="ghost"
        aria-label="Deselect verse"
        onClick={() => setSelectedVerse()}
      >
        <Icon name="x" />
      </Button>
      <InterlinearDialog aria-label={m.interlinear_open()}>
        <Button.Icon>
          <Text bold>α</Text>
        </Button.Icon>
      </InterlinearDialog>
      <Button
        size="small"
        emphasis="ghost"
        aria-label={m.annotation_share()}
        disabled={
          typeof navigator === 'undefined' ||
          typeof navigator.share !== 'function'
        }
        onClick={share}
      >
        <Icon name="share" />
      </Button>
      <WebSearchButton verseIds={selectedVerses} />
      <div className={cls.divider} />
      <HighlightButton verseId={selectedVerse} />
      <Button
        size="small"
        emphasis="ghost"
        aria-label="Add annotation"
        onClick={() => annotationPaneActions.openEditor(selectedVerses)}
      >
        <Icon name="chat" />
        <Text>Comment</Text>
      </Button>
    </div>
  );
}

function WebSearchButton({ verseIds }: { verseIds: readonly VerseId[] }) {
  const [provider] = useWebSearchProvider();
  return (
    <Button
      size="small"
      emphasis="ghost"
      aria-label={m.web_search_verse()}
      render={
        <a
          href={getVerseWebSearchUrl(verseIds, provider)}
          target="_blank"
          rel="noopener noreferrer"
        />
      }
      nativeButton={false}
    >
      <Icon name="globe" />
    </Button>
  );
}

function HighlightButton({ verseId }: { verseId: VerseId }) {
  const dbClient = useDbClient();
  const queryClient = useQueryClient();
  const { data: accountDid } = useQuery(currentUserDidQueryOptions);
  const { data: allHighlights, isLoading } = useLiveQuery(
    getHighlightCollections(dbClient).highlights,
  );
  const highlights = allHighlights?.filter(
    (highlight) => highlight.verseId === verseId,
  );
  const applied = highlights?.some(
    (highlight) =>
      highlight.status !== 'deleting' && highlight.status !== 'deleted',
  );
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      await toggleHighlight(dbClient, verseId);
      if (accountDid) {
        await requestHighlightSync(dbClient, accountDid);
        await queryClient.invalidateQueries({ queryKey: ['highlights'] });
      }
    },
    onError: () => {
      toast.error(m.highlight_save_error());
    },
  });

  return (
    <>
      <Button
        size="small"
        emphasis="ghost"
        aria-label={m.annotation_highlight_only()}
        toggled={!!applied}
        toggleMode="color"
        disabled={isLoading || mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        <Icon name="highlighter" />
      </Button>
    </>
  );
}
