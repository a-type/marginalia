import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';

import {
  listFollowingAnnotationsPage,
  listRecommendedAnnotationsPage,
} from '../lib/annotations/functions';
import { getAnnotationLike } from '../lib/annotations/likes';
import {
  getCurrentBlueskyProfile,
  getCurrentProfile,
  getProfileSetup,
  getProfilesForDids,
  listFollowedProfiles,
  listFollowSuggestions,
  searchBlueskyActors,
  type SearchBlueskyActorsInput,
} from '../lib/social/functions';

export const annotationLikeQueryOptions = (accountDid: string, uri: string) =>
  queryOptions({
    queryKey: ['social', 'annotation-like', accountDid, uri],
    queryFn: () => getAnnotationLike(accountDid, uri),
  });

export const profileSetupQueryOptions = () =>
  queryOptions({
    queryKey: ['social', 'profile-setup'],
    queryFn: getProfileSetup,
  });

export const followSuggestionsQueryOptions = queryOptions({
  queryKey: ['social', 'follow-suggestions'],
  queryFn: listFollowSuggestions,
});

export const followedProfilesQueryOptions = queryOptions({
  queryKey: ['social', 'followed-profiles'],
  queryFn: listFollowedProfiles,
});

export const followingAnnotationsQueryKey = ['social', 'following-annotations'];

export const recommendedAnnotationsQueryKey = [
  'social',
  'recommended-annotations',
];

export const openedFeedAnnotationKey = (id?: string) => [
  'social',
  'opened-annotation',
  id,
];

export const feedQueryOptions = (followingDid?: string) =>
  infiniteQueryOptions({
    queryKey: followingDid
      ? [...followingAnnotationsQueryKey, followingDid]
      : recommendedAnnotationsQueryKey,
    queryFn: ({ pageParam }) =>
      followingDid
        ? listFollowingAnnotationsPage({ data: { cursor: pageParam } })
        : listRecommendedAnnotationsPage({ data: { cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage, _pages, _lastPageParam, pageParams) =>
      pageParams.includes(lastPage.cursor) ? undefined : lastPage.cursor,
    staleTime: followingDid ? Infinity : 5 * 60_000,
    gcTime: Infinity,
  });

export const currentProfileQueryOptions = queryOptions({
  queryKey: ['social', 'current-profile'],
  queryFn: getCurrentProfile,
});

export const currentActorProfileQueryOptions = () =>
  queryOptions({
    queryKey: ['social', 'actor-profile'],
    queryFn: getCurrentBlueskyProfile,
  });

export const profilesForDidsQueryOptions = (dids: readonly string[]) => {
  const uniqueDids = [...new Set(dids)].sort();
  return queryOptions({
    queryKey: ['social', 'profiles-for-dids', uniqueDids],
    queryFn: () => getProfilesForDids({ data: { dids: uniqueDids } }),
  });
};

export const blueskyActorSearchQueryOptions = (
  input: SearchBlueskyActorsInput,
) =>
  queryOptions({
    queryKey: ['social', 'bluesky-actor-search', input.prefix],
    queryFn: () => searchBlueskyActors({ data: input }),
    enabled: input.prefix.length > 3,
  });
