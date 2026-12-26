import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';

import { timerSettingsQuery, updateTimerSettings } from '../api/settingsApi';

/**
 * Saves settings one after the other, also from a page that was left and opened
 * again, so that the answers come in the order in which the server saved them.
 */
export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateTimerSettings,
    scope: { id: 'timer-settings' },
    networkMode: 'always',
    onMutate: () => useAuthStore.getState().user?.id,
    onSuccess: async (updated, _sent, userId) => {
      // Someone else may have signed in by the time the server answers.
      if (useAuthStore.getState().user?.id !== userId) return;
      const { queryKey } = timerSettingsQuery();
      // An answer from before the change must not replace this one.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, updated);
    },
  });
}
