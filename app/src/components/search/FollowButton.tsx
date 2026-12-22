import { Button, type ButtonProps } from '@a-type/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { followProfile } from '../../lib/social/functions';
import { showActionError } from '../showActionError';
import {
  followedProfilesQueryOptions,
  followingAnnotationsQueryKey,
  followSuggestionsQueryOptions,
} from '../../queries/social';

export interface FollowButtonProps extends ButtonProps {
  did: string;
}

export function FollowButton({ did, ...props }: FollowButtonProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const follow = useMutation({
    onError: showActionError,
    mutationFn: (subject: string) => followProfile({ data: { subject } }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: followSuggestionsQueryOptions.queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: followedProfilesQueryOptions.queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: followingAnnotationsQueryKey,
        }),
        router.invalidate(),
      ]);
    },
  });

  return (
    <Button onClick={() => follow.mutate(did)} {...props}>
      Follow
    </Button>
  );
}
