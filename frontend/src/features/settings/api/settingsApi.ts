import type { Language } from '@/shared/i18n';
import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';
import type { Theme } from '@/shared/lib/theme';

/** How the timer works for a user. API_DESIGN.md, section 5.2, describes each setting. */
export interface TimerSettings {
  inspection: 'OFF' | '15S' | '17S';
  inspection_alerts: boolean;
  inspection_countdown: boolean;
  time_penalties: 'INSPECTION_AND_MANUAL' | 'MANUAL';
  hold_duration_ms: 0 | 300 | 550;
  stop_trigger: 'ANY_KEY' | 'SPACE';
  /** The steps of a solve that are timed one by one. Each press ends a step. */
  timed_steps: 'OFF' | 'CROSS_F2L_LL' | 'CROSS_F2L_OLL_PLL';
  time_precision: 'SECONDS' | 'CENTISECONDS' | 'MILLISECONDS';
  auto_save_solves: boolean;
}

/** How fast the user said that they solve a cube. */
export type StartingPoint =
  | 'CANNOT_SOLVE'
  | 'ONE_MINUTE'
  | 'THIRTY_SECONDS'
  | 'TWENTY_SECONDS'
  | 'TWELVE_SECONDS'
  | 'SKIPPED';

/** What the settings page changes. */
export interface Preferences extends TimerSettings {
  theme: Theme;
  /** Null until the app has told it. */
  language: Language | null;
}

export interface UserSettings extends Preferences {
  /** Null until the user has answered or skipped the question. */
  starting_point: StartingPoint | null;
}

/** The API's defaults, for visitors and while the saved settings are not known. */
export const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  inspection: 'OFF',
  inspection_alerts: true,
  inspection_countdown: true,
  time_penalties: 'INSPECTION_AND_MANUAL',
  hold_duration_ms: 300,
  stop_trigger: 'ANY_KEY',
  timed_steps: 'OFF',
  time_precision: 'CENTISECONDS',
  auto_save_solves: true,
};

const PATH = '/users/me/settings';

export const timerSettingsQuery = () =>
  queryOptions({
    queryKey: ['timer-settings'],
    queryFn: ({ signal }) => apiRequest<UserSettings>(PATH, { signal }),
  });

/** A partial update: omitted settings keep their value. */
export function updateTimerSettings(changes: Partial<UserSettings>): Promise<UserSettings> {
  return apiRequest<UserSettings>(PATH, { method: 'PATCH', body: changes });
}
