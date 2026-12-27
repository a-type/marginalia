import { Avatar, Box, Button, Tabs, TextSkeleton } from '@a-type/ui';
import {
  useInfiniteQuery,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { m } from '#/paraglide/messages';
import type { listFollowingAnnotationsPage } from '../../lib/annotations/functions';
import { parseVerseId } from '../../lib/bible/verse';
import type { SocialProfile } from '../../lib/social/functions';
import {
  feedQueryOptions,
  openedFeedAnnotationKey,
  profilesForDidsQueryOptions,
} from '../../queries/social';
import { translationBookVersesQueryOptions } from '../../queries/translations';
import { useAddReadingTab } from '../app/readingTabs';
import { retryQuery } from '../showActionError';
import cls from './SocialFeed.module.css';

type FeedAnnotation = Awaited<
  ReturnType<typeof listFollowingAnnotationsPage>
>['annotations'][number];

export function SocialFeed({
  accountDid,
  translationId,
}: {
  accountDid?: string | null;
  translationId: string;
}) {
  const recommended = <AnnotationFeed translationId={translationId} />;
  if (!accountDid) return recommended;
  return (
    <Tabs key={accountDid} defaultValue="recommended">
      <Box p squish="vertical">
        <Tabs.List aria-label={m.app_tab_social()}>
          <Tabs.Trigger value="recommended">
            {m.social_recommended()}
          </Tabs.Trigger>
          <Tabs.Trigger value="following">{m.social_following()}</Tabs.Trigger>
        </Tabs.List>
      </Box>
      <Tabs.Content value="recommended">{recommended}</Tabs.Content>
      <Tabs.Content value="following">
        <AnnotationFeed
          followingDid={accountDid}
          translationId={translationId}
        />
      </Tabs.Content>
    </Tabs>
  );
}

function AnnotationFeed({
  followingDid,
  translationId,
}: {
  followingDid?: string;
  translationId: string;
}) {
  const feed = useInfiniteQuery(feedQueryOptions(followingDid));
  const seen = new Set<string>();
  const pages = feed.data?.pages.map((page) =>
    page.annotations.filter(({ id }) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    }),
  );
  const showError = feed.isError && (!feed.data || feed.isFetchNextPageError);

  return (
    <section
      className={cls.feed}
      aria-label={followingDid ? m.social_feed_title() : m.social_recommended()}
    >
      {feed.isPending && (
        <Box col>
          <p role="status" className="sr-only">
            {m.social_feed_loading()}
          </p>
          <FeedItemSkeleton />
          <FeedItemSkeleton />
        </Box>
      )}
      {showError && !feed.data && (
        <Box p>
          <p role="alert">{m.social_feed_error()}</p>
        </Box>
      )}
      {!feed.isError && !feed.isPending && !feed.hasNextPage && !seen.size && (
        <Box p>
          <p>
            {followingDid
              ? m.social_feed_empty()
              : m.social_recommended_empty()}
          </p>
        </Box>
      )}
      {pages?.map((annotations) =>
        annotations.length ? (
          <FeedPage
            key={annotations[0].id}
            annotations={annotations}
            translationId={translationId}
          />
        ) : null,
      )}
      {(feed.hasNextPage || showError) && (
        <Button
          loading={feed.isFetching}
          onClick={() =>
            retryQuery(
              feed.data ? feed.fetchNextPage : feed.refetch,
              m.social_feed_error(),
            )
          }
        >
          {showError ? m.social_feed_retry() : m.social_feed_load_more()}
        </Button>
      )}
    </section>
  );
}

function FeedPage({
  annotations,
  translationId,
}: {
  annotations: FeedAnnotation[];
  translationId: string;
}) {
  const { data: profiles } = useQuery({
    ...profilesForDidsQueryOptions(
      annotations.map(({ authorDid }) => authorDid),
    ),
    gcTime: Infinity,
  });
  const byDid = new Map(
    profiles?.map((profile) => [profile.authorDid, profile]),
  );
  return annotations.map((annotation) => (
    <AnnotationPost
      key={annotation.id}
      annotation={annotation}
      profile={byDid.get(annotation.authorDid)}
      translationId={translationId}
    />
  ));
}

function AnnotationPost({
  annotation,
  profile,
  translationId,
}: {
  annotation: FeedAnnotation;
  profile?: SocialProfile;
  translationId: string;
}) {
  const addReadingTab = useAddReadingTab();
  const client = useQueryClient();
  const bookIds = [
    ...new Set(annotation.verses.map((id) => parseVerseId(id).bookId)),
  ];
  const books = useQueries({
    queries: bookIds.map((id) => ({
      ...translationBookVersesQueryOptions(translationId, id),
      gcTime: Infinity,
    })),
  });
  const ids = new Set(annotation.verses);
  const matches = new Map(
    books.flatMap(({ data }) =>
      data?.available
        ? data.verses
            .filter(({ id }) => ids.has(id))
            .map(({ id, text }) => [id, text] as const)
        : [],
    ),
  );
  const verses = annotation.verses.filter((id) => matches.has(id));
  const excerpt = verses.map((id) => matches.get(id)).join(' ');
  const handle = profile ? `@${profile.handle}` : annotation.authorDid;

  return (
    <article className={cls.post}>
      <header className={cls.author}>
        <Avatar
          aria-hidden="true"
          name={profile?.handle}
          imageSrc={profile?.avatar}
        />
        <strong>{handle}</strong>
      </header>
      <div>
        <blockquote className={`${cls.excerpt} ${cls.verse} @mode-dense`}>
          {excerpt ||
            (books.some(({ isPending }) => isPending)
              ? m.social_feed_verse_loading()
              : m.social_feed_verse_unavailable())}
        </blockquote>
        <p className={`${cls.excerpt} ${cls.annotation}`}>
          {annotation.comment}
        </p>
      </div>
      <button
        type="button"
        className={cls.open}
        disabled={!verses.length}
        aria-label={m.social_feed_open_by({ handle })}
        onClick={() => {
          const first = verses.at(0);
          if (!first) return;
          const { bookId, chapter } = parseVerseId(first);
          client.setQueryData(
            openedFeedAnnotationKey(annotation.id),
            annotation,
          );
          addReadingTab({
            translation: translationId,
            book: bookId,
            chapter,
            verses: verses.join(','),
            annotation: annotation.id,
          });
        }}
      />
    </article>
  );
}

function FeedItemSkeleton() {
  return (
    <article className={cls.post}>
      <header className={cls.author}>
        <Avatar aria-hidden="true" name="" />
        <strong>
          <TextSkeleton maxLength={20} />
        </strong>
      </header>
      <div>
        <blockquote className={`${cls.excerpt} ${cls.verse} @mode-dense`}>
          <TextSkeleton maxLength={100} />
        </blockquote>
        <p className={`${cls.excerpt} ${cls.annotation}`}>
          <TextSkeleton maxLength={50} />
        </p>
      </div>
    </article>
  );
}
