import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { useAuthStore } from '@/features/identity';
import { useMounted } from '@/shared/lib/useMounted';
import { toast, useFailureMessage } from '@/shared/ui';

import { type TimerSettings, timerSettingsQuery, updateTimerSettings } from '../api/settingsApi';

const NOT_SAVED = 'The settings could not be saved';

/** The changes that differ from these settings. */
function without(changes: Partial<TimerSettings>, settings: TimerSettings): Partial<TimerSettings> {
  return Object.fromEntries(
    Object.entries(changes).filter(
      ([name, value]) => value !== settings[name as keyof TimerSettings],
    ),
  );
}

export interface TimerPreferencesForm {
  /** As the user has set them, saved or not. Undefined until they are loaded. */
  values: TimerSettings | undefined;
  change: (changed: Partial<TimerSettings>) => void;
  hasChanges: boolean;
  isSaving: boolean;
  /** Resolves to whether everything the user has set is saved. */
  save: () => Promise<boolean>;
}

/** What the user changes in the settings of the timer before they save it. */
export function useTimerPreferences(saved: TimerSettings | undefined): TimerPreferencesForm {
  const queryClient = useQueryClient();
  const isMounted = useMounted();
  // Only what the user changed, so that saving leaves the rest alone.
  const [changes, setChanges] = useState<Partial<TimerSettings>>({});
  const [hasFailed, setHasFailed] = useState(false);
  /** The changes when an answer arrives, which can be others than those sent. */
  const latest = useRef(changes);
  const running = useRef<Promise<boolean>>(undefined);

  function keep(next: Partial<TimerSettings>) {
    latest.current = next;
    setChanges(next);
  }

  // One after the other, also from a form that was left and opened again, so
  // that the answers come in the order in which the server saved them.
  const update = useMutation({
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

  /** A save that is still running can change what there is to save, so it comes first. */
  function save(): Promise<boolean> {
    setHasFailed(false);
    const before = running.current;
    const next = before ? before.then(() => send(true)) : send(false);
    running.current = next;
    void next.then(() => {
      if (running.current === next) running.current = undefined;
    });
    return next;
  }

  async function send(isFollowUp: boolean): Promise<boolean> {
    const current = queryClient.getQueryData(timerSettingsQuery().queryKey);
    if (!current) return false;
    const sent = without(latest.current, current);
    if (Object.keys(sent).length === 0) {
      keep({});
      if (!isFollowUp) toast.success('Settings saved');
      return true;
    }

    const userId = useAuthStore.getState().user?.id;
    try {
      const updated = await update.mutateAsync(sent);
      // Keeps what the user changed again in the meantime.
      keep(without(latest.current, updated));
    } catch {
      if (isMounted()) setHasFailed(true);
      // The form is gone, so say it where the user is now.
      else if (useAuthStore.getState().user?.id === userId) toast.error(NOT_SAVED);
      return false;
    }
    if (useAuthStore.getState().user?.id !== userId) return false;
    if (Object.keys(latest.current).length > 0) return false;
    toast.success('Settings saved');
    return true;
  }

  useFailureMessage({ title: NOT_SAVED }, hasFailed, () => void save());

  return {
    values: saved && { ...saved, ...changes },
    change: (changed) => {
      keep({ ...latest.current, ...changed });
      setHasFailed(false);
    },
    hasChanges: saved !== undefined && Object.keys(without(changes, saved)).length > 0,
    isSaving: update.isPending,
    save,
  };
}
