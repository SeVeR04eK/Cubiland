import { t } from '@lingui/core/macro';

import type { TimerSettings } from '@/features/settings';

import type { Penalty } from '../api/types';

/** From when a solve that starts after a WCA inspection gets +2, and then DNF. */
const PLUS_TWO_AFTER_MS = 15_000;
const DNF_AFTER_MS = 17_000;

/** How long an inspection may take. */
export const INSPECTION_SECONDS = { OFF: 0, '15S': 15, '17S': 17 };

/** The penalty of a solve that starts after this much inspection. */
export function inspectionPenalty(settings: TimerSettings, inspectedMs: number): Penalty {
  if (settings.inspection !== '15S' || settings.time_penalties === 'MANUAL') return 'NONE';
  if (inspectedMs > DNF_AFTER_MS) return 'DNF';
  return inspectedMs > PLUS_TWO_AFTER_MS ? 'PLUS_TWO' : 'NONE';
}

/** What the clock shows during the inspection: the seconds left, then the penalty. */
export function formatInspection(settings: TimerSettings, inspectedMs: number): string {
  const penalty = inspectionPenalty(settings, inspectedMs);
  if (penalty === 'DNF') return 'DNF';
  if (penalty === 'PLUS_TWO') return '+2';
  if (!settings.inspection_countdown) return t`Inspect`;
  return String(
    Math.max(0, Math.ceil(INSPECTION_SECONDS[settings.inspection] - inspectedMs / 1000)),
  );
}
