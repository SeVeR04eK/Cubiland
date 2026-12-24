import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';

import { DEFAULT_TIMER_SETTINGS, type TimerSettings, timerSettingsQuery } from '../api/settingsApi';

/**
 * The user's settings, or the defaults for visitors and for as long as the
 * saved ones are not loaded, so that the timer never has to wait for them.
 */
export function useTimerSettings(): TimerSettings {
  const signedIn = useAuthStore((state) => state.user !== null);
  const { data } = useQuery({ ...timerSettingsQuery(), enabled: signedIn });
  return (signedIn && data) || DEFAULT_TIMER_SETTINGS;
}

/** How many digits after the point a time has with this smallest unit. */
export const TIME_DECIMALS = { SECONDS: 0, CENTISECONDS: 2, MILLISECONDS: 3 } as const;

/** How many digits after the point the user wants to see in a time. */
export function useTimeDecimals(): 0 | 2 | 3 {
  return TIME_DECIMALS[useTimerSettings().time_precision];
}
