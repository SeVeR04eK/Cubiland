import { t } from '@lingui/core/macro';

import type { Mark } from '../api/types';

/** Every state of a case, in the order in which a user goes through them. */
export const MARK_STATES = [
  { name: 'not-yet', label: t`Not yet`, mark: undefined },
  { name: 'learning', label: t`Learning`, mark: 'LEARNING' },
  { name: 'learned', label: t`Learned`, mark: 'LEARNED' },
] as const satisfies { name: string; label: string; mark: Mark | undefined }[];

export type MarkState = (typeof MARK_STATES)[number]['name'];

export const stateOf = (mark: Mark | undefined): MarkState =>
  MARK_STATES.find((state) => state.mark === mark)!.name;

export const labelOf = (name: MarkState) => MARK_STATES.find((state) => state.name === name)!.label;

export const isMarkState = (text: string): text is MarkState =>
  MARK_STATES.some(({ name }) => name === text);
