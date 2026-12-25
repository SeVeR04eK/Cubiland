import type { Algorithm } from '@/features/algorithms';
import { numberWord, numberWordCapital } from '@/shared/lib/numberWords';

/** Precise enough for a glance at a cube: "2.8". */
export const inSeconds = (ms: number) => (ms / 1000).toFixed(1);

const joined = (cases: readonly Algorithm[]) => cases.map(({ name }) => name).join(' and ');

/** What the result says about the cases that were not recognised. */
export function whatToLookAt(missed: readonly Algorithm[]): string {
  if (missed.length === 0) return 'You knew every one of them.';
  if (missed.length === 1) return `${joined(missed)} is the one to look at again.`;
  if (missed.length === 2) return `${joined(missed)} are the two to look at again.`;
  return `${numberWordCapital(missed.length)} cases are worth another look.`;
}

/** The button that asks only for those cases. */
export function practiseLabel(missed: readonly Algorithm[]): string {
  return missed.length > 2
    ? `Practise these ${numberWord(missed.length)}`
    : `Practise ${joined(missed)}`;
}
