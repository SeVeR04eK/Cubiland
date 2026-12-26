import { countOf } from '@/shared/lib/countOf';

/** How many turns a solution has, and how fast they were. */
export function turnsOf(turnCount: number, durationMs: number): string {
  const count = countOf(turnCount, 'turn');
  if (turnCount === 0 || durationMs === 0) return `${count}.`;
  return `${count}, ${((turnCount * 1000) / durationMs).toFixed(1)} a second.`;
}
