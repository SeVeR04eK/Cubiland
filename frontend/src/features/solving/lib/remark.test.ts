import { describe, expect, it } from 'vitest';

import { FAMOUS_SOLVES } from '@/shared/lib/famousSolves';

import type { Goal, TimedSolve } from '../api/types';
import { calculateStatistics } from './averages';
import { remarkOn, type Standing } from './remark';

/** Where the user stands after these times of one session, the first one first. */
function after(times: number[], personalBest?: number | null): Standing {
  const solves = times.map((time, index): TimedSolve => ({
    id: String(index).padStart(3, '0'),
    session_id: 'session-1',
    duration_ms: time === Infinity ? 1000 : time,
    penalty: time === Infinity ? 'DNF' : 'NONE',
    scramble: null,
    solved_at: new Date(Date.UTC(2026, 11, 24, 10, index)).toISOString(),
  }));
  return { metrics: calculateStatistics(solves), total: times.length, personalBest };
}

/** What is said about the last of these times. */
function remark(times: number[], personalBest?: number | null) {
  const time = times.at(-1)!;
  return remarkOn(time, after(times.slice(0, -1), personalBest), after(times), 2, null);
}

describe('remarkOn', () => {
  it('names the limit that a personal best has broken for the first time', () => {
    expect(remark([61_140, 58_410], 61_140)).toEqual({
      kind: 'record',
      text: 'Your first solve under a minute.',
      detail: 'The old best was 1:01.14.',
    });
    expect(remark([31_000, 9_990], 31_000)?.text).toBe('Your first solve under 10 seconds.');
    expect(remark([130_000, 119_000], 130_000)?.text).toBe('Your first solve under 2 minutes.');
  });

  it('says that a personal best is one when no limit is broken', () => {
    expect(remark([58_410, 58_400], 58_410)).toEqual({
      kind: 'record',
      text: 'Your new personal best.',
      detail: 'The old best was 58.41.',
    });
  });

  it('leaves the old best out when it looks the same as the new one', () => {
    expect(remark([58_414, 58_411], 58_414)).toEqual({
      kind: 'record',
      text: 'Your new personal best.',
      detail: undefined,
    });
  });

  it('counts the best of every session, and not the first solve', () => {
    expect(remark([20_000, 19_000], 15_000)?.kind).toBe('plain');
    expect(remark([20_000], null)?.kind).toBe('plain');
    expect(remark([20_000, 19_000], undefined)?.kind).toBe('plain');
  });

  it('announces a new best average, the average of 5 before all others', () => {
    const times = [20_000, 20_000, 20_000, 20_000, 20_000, 15_000, 15_000];
    expect(remark(times, 10_000)).toEqual({
      kind: 'news',
      text: 'New best average of 5: 18.33.',
    });
    expect(remark([...times.slice(0, 5), 25_000, 21_000, 20_000, 18_000], 10_000)).toEqual({
      kind: 'news',
      text: 'New best mean of 3: 19.66.',
    });
  });

  it('announces the first average of a kind, the longest one first', () => {
    const steady = Array.from({ length: 12 }, () => 20_000);
    expect(remark(steady.slice(0, 5), 10_000)?.text).toBe('First average of 5: 20.00.');
    expect(remark(steady, 10_000)?.text).toBe('First average of 12: 20.00.');
  });

  it('says where the average stands when there is nothing new', () => {
    expect(remark([10_000, 10_000, 10_000, 10_000, 10_000, 20_000, 20_000], 9_000)).toEqual({
      kind: 'plain',
      text: 'Your average of 5 is now 13.33.',
    });
    expect(remark([10_000, 10_000, 10_000, Infinity, Infinity], 9_000)?.text).toBe(
      'Your average of 5 is now DNF.',
    );
  });

  it('counts what is missing for the first average', () => {
    expect(remark([20_000], null)?.text).toBe('Four more solves for your first average of 5.');
    expect(remark([20_000, 20_000, Infinity, 21_000], 9_000)?.text).toBe(
      'One more solve for your first average of 5.',
    );
  });

  it('says nothing while the session is not loaded', () => {
    expect(remarkOn(20_000, {}, {}, 2, null)).toBeUndefined();
  });

  it('compares a famous scramble with its record, after what is new', () => {
    const { scramble } = FAMOUS_SOLVES[3]!;
    const remarkFor = (times: number[]) =>
      remarkOn(times.at(-1)!, after(times.slice(0, -1), 10_000), after(times), 2, scramble);

    expect(remarkFor([20_000])).toEqual({
      kind: 'news',
      text: 'Max Park needed 3.13 seconds for this scramble.',
    });
    expect(remarkFor([20_000, 20_000, 20_000, 20_000, 20_000])).toEqual({
      kind: 'news',
      text: 'First average of 5: 20.00.',
      detail: 'Max Park needed 3.13 seconds for this scramble.',
    });
  });

  describe('with goals', () => {
    const goal = (kind: Goal['kind'], target: number): Goal => ({
      kind,
      target,
      set_at: '2026-12-26T12:00:00Z',
    });
    /** What is said about the last of these times to someone with goals. */
    const remarkWith = (
      goals: Goal[],
      times: number[],
      { personalBest = 5_000, solvesToday }: { personalBest?: number; solvesToday?: number } = {},
    ) =>
      remarkOn(
        times.at(-1)!,
        { ...after(times.slice(0, -1), personalBest), goals, solvesToday },
        after(times),
        2,
        null,
      );
    const five = [21_000, 21_000, 21_000, 22_000];

    it('says that an average has reached one, and what else is new', () => {
      expect(remarkWith([goal('AO5', 21_100)], [...five, 20_000])).toEqual({
        kind: 'news',
        text: 'You reached your goal: average of 5 under 21.10.',
        detail: 'First average of 5: 21.00.',
      });
    });

    it('says it about a personal best, which stays one', () => {
      expect(remarkWith([goal('SINGLE', 10_000)], [9_990], { personalBest: 12_000 })).toEqual({
        kind: 'record',
        text: 'You reached your goal: single under 10.00.',
        detail: 'Your first solve under 10 seconds.',
      });
    });

    it('names all of them when there are several', () => {
      const goals = [goal('SINGLE', 20_500), goal('AO5', 21_100), goal('AO12', 30_000)];
      expect(remarkWith(goals, [...five, 20_000])).toEqual({
        kind: 'news',
        text: 'You reached two of your goals.',
        detail: 'Single under 20.50, average of 5 under 21.10.',
      });
    });

    it.each([
      ['the last solve of the day', 49, 'You reached your goal: 50 solves a day.'],
      ['a solve before it', 48, undefined],
      ['a solve after it', 50, undefined],
      ['a day that is not known', undefined, undefined],
    ])('counts the solves of today with %s', (_what, solvesToday, text) => {
      expect(remarkWith([goal('SOLVES_A_DAY', 50)], [21_000], { solvesToday })?.text).toBe(
        text ?? 'Four more solves for your first average of 5.',
      );
    });

    it('says it only once, also before the first solve is saved', () => {
      const goals = [goal('SINGLE', 20_500), goal('AO5', 21_100)];
      const remark = remarkWith(goals, [...five, 20_000, 20_000]);
      expect(remark?.text).toBe('New best average of 5: 20.66.');
    });

    it('says nothing about a goal that is as far as the result', () => {
      const remark = remarkWith([goal('AO5', 21_000)], [...five, 20_000]);
      expect(remark?.text).toBe('First average of 5: 21.00.');
    });
  });
});
