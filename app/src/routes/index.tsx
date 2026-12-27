import { createFileRoute, redirect } from '@tanstack/react-router';

import { HomeContent } from '#/components/home/HomeContent';
import { getShowHomeOnStartup } from '#/components/home/useShowHomeOnStartup';
import { readStoredTranslationId } from '#/lib/bible/source';
import { feedQueryOptions } from '#/queries/social';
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
      if (context.queryClient.getQueryData(feedQueryOptions().queryKey)) {
        await lectionary;
      }
      void context.queryClient.prefetchInfiniteQuery(feedQueryOptions());
    }

    void context.queryClient.prefetchQuery(currentUserDidQueryOptions);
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
