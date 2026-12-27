import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';

import { DEFAULT_TIMER_SETTINGS, type TimerSettings, timerSettingsQuery } from '../api/settingsApi';
import { useLastSettings } from './lastSettings';

/**
 * The user's settings, or the defaults for visitors. While the saved ones are
 * not loaded, those that this browser knows from the last time take their place,
 * so that the timer never has to wait for them.
 */
export function useTimerSettings(): TimerSettings {
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.id);
  const { data } = useQuery({ ...timerSettingsQuery(), enabled: userId !== undefined });
  const last = useLastSettings();
  if (userId && data) return data;
  // Without a connection nobody can tell who it is, but it was that user before.
  const isTheirs = userId ? last.userId === userId : status === 'error';
  return (isTheirs && last.settings) || DEFAULT_TIMER_SETTINGS;
}

/** How many digits after the point a time has with this smallest unit. */
export const TIME_DECIMALS = { SECONDS: 0, CENTISECONDS: 2, MILLISECONDS: 3 } as const;

/** How many digits after the point the user wants to see in a time. */
export function useTimeDecimals(): 0 | 2 | 3 {
  return TIME_DECIMALS[useTimerSettings().time_precision];
}
