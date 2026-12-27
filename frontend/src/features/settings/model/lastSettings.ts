import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { useAuthStore } from '@/features/identity';

import { type TimerSettings, timerSettingsQuery } from '../api/settingsApi';

interface LastSettings {
  /** Whose they are: another user of this browser does not get them. */
  userId: string | null;
  settings: TimerSettings | null;
}

/** The settings that the user had last, for a timer that opens without a connection. */
export const useLastSettings = create<LastSettings>()(
  persist((): LastSettings => ({ userId: null, settings: null }), {
    name: 'cubiland-timer-settings',
  }),
);

/** Keeps them up to date, and forgets them when the user signs out. */
export function useRememberSettings(): void {
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.id);
  const { data } = useQuery({ ...timerSettingsQuery(), enabled: status === 'authenticated' });

  useEffect(() => {
    if (status === 'anonymous') useLastSettings.setState({ userId: null, settings: null });
    else if (userId && data) useLastSettings.setState({ userId, settings: data });
  }, [status, userId, data]);
}
