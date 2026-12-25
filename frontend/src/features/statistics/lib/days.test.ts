import { describe, expect, it } from 'vitest';

import type { Solve } from '@/features/solving';
import { storedSolve } from '@/features/solving/test/fixtures';

import { groupByDay, meanOf, sessionsOf } from './days';

/** Solves of a day, newest first. */
const ofDay = (day: number, count: number): Solve[] =>
  Array.from({ length: count }, (_, index) =>
    storedSolve(`${day}-${index}`, 'main', {
      solved_at: new Date(2026, 11, day, 18, 59 - index).toISOString(),
    }),
  );

const lengths = (solves: Solve[], hasOlder: boolean, around = {}) =>
  groupByDay(solves, { hasOlder, ...around }).map((day) => [day.solves.length, day.isPartial]);

describe('groupByDay', () => {
  it('puts the solves of a day together', () => {
    expect(lengths([...ofDay(22, 3), ...ofDay(20, 2)], false)).toEqual([
      [3, false],
      [2, false],
    ]);
    expect(groupByDay([], { hasOlder: false })).toEqual([]);
  });

  it('keeps back a day that may not be complete', () => {
    expect(lengths([...ofDay(22, 3), ...ofDay(20, 2)], true)).toEqual([[3, false]]);
  });

  it('shows it when it is the only one or already long', () => {
    expect(lengths(ofDay(22, 5), true)).toEqual([[5, true]]);
    expect(lengths([...ofDay(22, 1), ...ofDay(20, 50)], true)).toEqual([
      [1, false],
      [50, true],
    ]);
  });

  it('shows all solves around the one that the user came for', () => {
    const solves = [...ofDay(22, 1), ...ofDay(21, 4), ...ofDay(20, 2)];
    expect(lengths(solves, true, { isWhole: true, hasNewer: true })).toEqual([
      [1, true],
      [4, false],
      [2, true],
    ]);
    expect(lengths(solves, false, { isWhole: true })).toEqual([
      [1, false],
      [4, false],
      [2, false],
    ]);
  });
});

describe('meanOf', () => {
  it('leaves out the DNFs and counts the added seconds', () => {
    const solves = [
      storedSolve('1', 'main', { duration_ms: 10_000 }),
      storedSolve('2', 'main', { duration_ms: 9_001, penalty: 'PLUS_TWO' }),
      storedSolve('3', 'main', { duration_ms: 1_000, penalty: 'DNF' }),
    ];
    expect(meanOf(solves)).toBe(10_501);
    expect(meanOf(solves.slice(2))).toBeNull();
  });
});

describe('sessionsOf', () => {
  const names = new Map([
    ['a', 'Evenings'],
    ['b', 'School breaks'],
  ]);
  const solves = (...ids: string[]) => ids.map((id, index) => storedSolve(`${index}`, id));

  it('names up to two sessions and counts more of them', () => {
    expect(sessionsOf(solves('a', 'a'), names)).toBe('Evenings');
    expect(sessionsOf(solves('a', 'b', 'a'), names)).toBe('Evenings and School breaks');
    expect(sessionsOf(solves('a', 'b', 'c'), names)).toBe('3 sessions');
  });

  it('says nothing while a name is unknown', () => {
    expect(sessionsOf(solves('a', 'c'), names)).toBeUndefined();
  });
});
