import { joinNames } from '@/shared/i18n';
import { plural, t } from '@lingui/core/macro';

import type { Algorithm } from '@/features/algorithms';
import { numberWord, numberWordCapital } from '@/shared/lib/numberWords';

/** Precise enough for a glance at a cube: "2.8". */
export const inSeconds = (ms: number) => (ms / 1000).toFixed(1);

const joined = (cases: readonly Algorithm[]) => joinNames(cases.map(({ name }) => name));

/** What the result says about the cases that were not recognised. */
export function whatToLookAt(missed: readonly Algorithm[]): string {
  if (missed.length === 0) return t`You knew every one of them.`;
  const names = joined(missed);
  if (missed.length === 1) return t`${names} is the one to look at again.`;
  if (missed.length === 2) return t`${names} are the two to look at again.`;
  return plural(missed.length, {
    one: `${numberWordCapital(missed.length)} case is worth another look.`,
    other: `${numberWordCapital(missed.length)} cases are worth another look.`,
  });
}

/** The button that asks only for those cases. */
export function practiseLabel(missed: readonly Algorithm[]): string {
  const [names, number] = [joined(missed), numberWord(missed.length)];
  return missed.length > 2 ? t`Practise these ${number}` : t`Practise ${names}`;
}
