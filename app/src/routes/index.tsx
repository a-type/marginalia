import { createFileRoute, redirect } from '@tanstack/react-router';

import { HomeContent } from '#/components/home/HomeContent';
import { getShowHomeOnStartup } from '#/components/home/useShowHomeOnStartup';
import { readStoredTranslationId } from '#/lib/bible/source';
import { followingAnnotationsQueryOptions } from '#/queries/social';
import { currentUserDidQueryOptions } from '#/queries/user';
import { AppShell } from '../components/app/AppShell';
import {
  getMostRecentlyVisitedReadingTab,
  getReadingTabDestination,
  visitReadingTab,
} from '../lib/bible/reading-tabs';
import { getVisitedBefore } from '../lib/firstTimeUse/visitedBeforeState';
import { formatLectionaryDate } from '../lib/lectionary';
import { lectionaryReadingsQueryOptions } from '../queries/lectionary';

export const Route = createFileRoute('/')({
  loader: async ({ location, context }) => {
    const tab =
      location.state.skipHomeRestore || getShowHomeOnStartup()
        ? undefined
        : getMostRecentlyVisitedReadingTab();
    if (tab) {
      visitReadingTab(tab.id);
      throw redirect({
        ...getReadingTabDestination(tab),
        replace: true,
      });
    }
    if (getVisitedBefore()) {
      const lectionary = context.queryClient.prefetchQuery(
        lectionaryReadingsQueryOptions(formatLectionaryDate(new Date()), 'rcl'),
      );
      const did = context.queryClient.getQueryData(
        currentUserDidQueryOptions.queryKey,
      );
      if (
        did &&
        context.queryClient.getQueryData(
          followingAnnotationsQueryOptions(did).queryKey,
        )
      ) {
        await lectionary;
      }
    }

    void context.queryClient
      .prefetchQuery(currentUserDidQueryOptions)
      .then(() => {
        const did = context.queryClient.getQueryData(
          currentUserDidQueryOptions.queryKey,
        );
        if (did)
          void context.queryClient.prefetchInfiniteQuery(
            followingAnnotationsQueryOptions(did),
          );
      });
    return readStoredTranslationId();
  },
  component: HomePage,
});

function HomePage() {
  return (
    <AppShell>
      <HomeContent />
    </AppShell>
  );
}
