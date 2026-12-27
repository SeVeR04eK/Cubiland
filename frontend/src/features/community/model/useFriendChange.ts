import { t } from '@lingui/core/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/services/api';
import { toast } from '@/shared/ui';

import { FRIENDS_KEY } from '../api/friendApi';

/** A change of who the user's friends are, with everything on the page that depends on it. */
export function useFriendChange<T, V = void>(
  mutationFn: (variables: V) => Promise<T>,
  onSuccess?: (result: T) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess,
    onError: (error) => {
      toast.error(t`That did not work`, { description: reasonOf(error) });
    },
    // Friends also see each other's private profile. After a failure, the other
    // user can have changed something.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: FRIENDS_KEY }),
        queryClient.invalidateQueries({ queryKey: ['people'] }),
      ]),
  });
}

function reasonOf(error: Error): string {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 404) return t`This user can no longer be found.`;
  if (status === 409) return t`One of you has 200 friends or requests already. That is the most.`;
  if (status === 429) return t`You have done this very often. Try again in an hour.`;
  return t`Check your connection, then try again.`;
}
