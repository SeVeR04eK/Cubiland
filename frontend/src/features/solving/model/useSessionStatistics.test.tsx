import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { overviewQuery, recentSolvesQuery, timesQuery } from '../api/queries';
import type { Solve } from '../api/types';
import { DNF, type Metric } from '../lib/averages';
import { createTestClient, storedSolve, stubSolvingApi } from '../test/fixtures';
import { useSessionStatistics } from './useSessionStatistics';

const NEWEST = Date.UTC(2026, 11, 1, 12);

/** A solve that ended some minutes before the newest saved one. */
const solve = (id: string, duration_ms: number, minutesAgo: number, changes: Partial<Solve> = {}) =>
  storedSolve(id, 'session-1', {
    duration_ms,
    solved_at: new Date(NEWEST - minutesAgo * 60_000).toISOString(),
    ...changes,
  });

/** 150 solves of 20 seconds, of which 100 are loaded, with some other times. */
const longSession = (times: Record<number, number> = {}) =>
  Array.from({ length: 150 }, (_, index) =>
    solve(`saved-${String(index).padStart(3, '0')}`, times[index] ?? 20_000, index),
  );

/** The statistics of a long session once everything is loaded. */
async function statisticsWith(saved: Solve[], unsaved: Solve[]) {
  stubSolvingApi().solves = saved;
  const client = createTestClient();
  const { result } = renderHook(
    () => {
      const recent = useQuery(recentSolvesQuery('session-1')).data;
      return useSessionStatistics({
        sessionId: 'session-1',
        recent,
        unsavedHere: unsaved,
        unsavedWithCube: unsaved,
        puzzle: 'CUBE_3',
      });
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => {
    expect(result.current.statistics).toBeDefined();
    expect(client.getQueryData(timesQuery('session-1').queryKey)).toBeDefined();
    expect(client.getQueryData(overviewQuery('CUBE_3').queryKey)).toBeDefined();
    expect(client.isFetching()).toBe(0);
  });
  const { statistics, personalBest } = result.current;
  const best = (name: Metric) => statistics!.find(({ metric }) => metric === name)!.best;
  return { metrics: statistics!, best, personalBest };
}

describe('useSessionStatistics in a long session', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds new unsaved solves to what the API returns', async () => {
    const { best, personalBest } = await statisticsWith(longSession({ 140: 9_000 }), [
      solve('new-1', 8_000, -1),
      solve('new-2', 5_000, -2, { penalty: 'DNF' }),
    ]);

    expect(best('SINGLE')).toBe(8_000);
    expect(best('MO3')).toBe(16_000);
    expect(personalBest).toEqual({ id: 'new-1', time: 8_000 });
  });

  it('counts the new penalty of a solve whose save was not answered', async () => {
    const saved = longSession({ 3: 9_000 });
    const { best, personalBest } = await statisticsWith(saved, [{ ...saved[3]!, penalty: 'DNF' }]);

    // What was second best is not known here.
    expect(best('SINGLE')).toBeUndefined();
    expect(best('MO3')).toBeUndefined();
    expect(personalBest).toBeUndefined();
  });

  it('keeps the best when the penalty of such a solve is the same', async () => {
    const saved = longSession({ 3: 9_000 });
    const { best, personalBest } = await statisticsWith(saved, [saved[3]!]);

    expect(best('SINGLE')).toBe(9_000);
    expect(personalBest).toEqual({ id: 'saved-003', time: 9_000 });
  });

  it('does not show a best of solves that another one now stands between', async () => {
    const saved = longSession({ 50: 1_000, 51: 1_000, 52: 1_000 });
    const { best } = await statisticsWith(saved, [
      solve('between', 5_000, 50.5, { penalty: 'DNF' }),
    ]);

    expect(best('MO3')).toBeUndefined();
    expect(best('SINGLE')).toBe(1_000);
  });

  it('waits with an unsaved solve that is older than the loaded ones and may be stored', async () => {
    const saved = longSession({ 120: 5_000 });
    for (const unsaved of [
      solve('new', 5_000, 120.5),
      saved[120]!,
      { ...saved[120]!, penalty: 'DNF' as const },
    ]) {
      const { best, metrics } = await statisticsWith(saved, [unsaved]);

      expect(best('SINGLE')).toBeUndefined();
      // Those of the newest solves are certain.
      expect(metrics[0]!.current).toBe(20_000);
    }
  });

  it('is a DNF when every solve is one', async () => {
    const saved = longSession().map((item): Solve => ({ ...item, penalty: 'DNF' }));
    const { best, personalBest } = await statisticsWith(saved, []);

    expect(best('SINGLE')).toBe(DNF);
    expect(personalBest).toBeNull();
  });
});
