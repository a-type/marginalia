import { Divider, ScrollArea } from '@a-type/ui';
import { useQuery } from '@tanstack/react-query';
import { readStoredTranslationId } from '../../lib/bible/source';
import { getVisitedBefore } from '../../lib/firstTimeUse/visitedBeforeState';
import { m } from '../../paraglide/messages';
import { currentUserDidQueryOptions } from '../../queries/user';
import { InstallHint } from '../app/InstallHint';
import { FollowingAnnotations } from '../social/FollowingAnnotations';
import { Introduction } from './Introduction';
import { Lectionary } from './Lectionary';

export function HomeContent({
  scrollRestorationId = 'home',
}: {
  scrollRestorationId?: string;
}) {
  return (
    <>
      <InstallHint content={m.install_hint()} />
      <ScrollArea.Root>
        <ScrollArea.Viewport data-scroll-restoration-id={scrollRestorationId}>
          <ScrollArea.Content>
            {!getVisitedBefore() ? (
              <Introduction />
            ) : (
              <ReturningVisitorContent />
            )}
          </ScrollArea.Content>
          <ScrollArea.ViewportFades />
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar />
        <ScrollArea.Scrollbar orientation="horizontal" />
        <ScrollArea.Corner />
      </ScrollArea.Root>
    </>
  );
}

function ReturningVisitorContent() {
  const userDidQuery = useQuery(currentUserDidQueryOptions);
  return (
    <>
      <Lectionary readingTypes={['daily', 'red_letter']} />
      <Divider />
      {userDidQuery.data && (
        <FollowingAnnotations
          accountDid={userDidQuery.data}
          translationId={readStoredTranslationId()}
        />
      )}
    </>
  );
}
