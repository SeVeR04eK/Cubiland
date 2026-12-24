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
        unsaved,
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
    expect(client.getQueryData(overviewQuery('session-1').queryKey)).toBeDefined();
    expect(client.isFetching()).toBe(0);
  });
  const { statistics, personalBestId } = result.current;
  const best = (name: Metric) => statistics!.metrics.find(({ metric }) => metric === name)!.best;
  return { ...statistics!, best, personalBestId };
}

describe('useSessionStatistics in a long session', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds new unsaved solves to what the API returns', async () => {
    const { best, mean, dnfs, personalBestId } = await statisticsWith(longSession({ 140: 9_000 }), [
      solve('new-1', 8_000, -1),
      solve('new-2', 5_000, -2, { penalty: 'DNF' }),
    ]);

    expect(best('SINGLE')).toBe(8_000);
    expect(best('MO3')).toBe(16_000);
    expect(mean).toBe(Math.round((149 * 20_000 + 9_000 + 8_000) / 151));
    expect(dnfs).toBe(1);
    expect(personalBestId).toBe('new-1');
  });

  it('counts the new penalty of a solve whose save was not answered', async () => {
    const saved = longSession({ 3: 9_000 });
    const { best, mean, dnfs, personalBestId } = await statisticsWith(saved, [
      { ...saved[3]!, penalty: 'DNF' },
    ]);

    expect(mean).toBe(20_000);
    expect(dnfs).toBe(1);
    // What was second best is not known here.
    expect(best('SINGLE')).toBeUndefined();
    expect(best('MO3')).toBeUndefined();
    expect(personalBestId).toBeUndefined();
  });

  it('keeps the best when the penalty of such a solve is the same', async () => {
    const saved = longSession({ 3: 9_000 });
    const { best, mean, personalBestId } = await statisticsWith(saved, [saved[3]!]);

    expect(best('SINGLE')).toBe(9_000);
    expect(mean).toBe(Math.round((149 * 20_000 + 9_000) / 150));
    expect(personalBestId).toBe('saved-003');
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
      const { best, mean, dnfs, metrics } = await statisticsWith(saved, [unsaved]);

      expect(best('SINGLE')).toBeUndefined();
      expect(mean).toBeUndefined();
      expect(dnfs).toBeUndefined();
      // Those of the newest solves are certain.
      expect(metrics[0]!.current).toBe(20_000);
    }
  });

  it('adds an unsaved solve to the exact mean, not to the rounded one', async () => {
    // 151,424 ms in 150 solves, which the API rounds to 1,009.
    const saved = Array.from({ length: 150 }, (_, index) =>
      solve(`s-${index}`, index < 74 ? 1_010 : 1_009, index),
    );
    expect(saved.reduce((sum, { duration_ms }) => sum + duration_ms, 0)).toBe(151_424);

    expect((await statisticsWith(saved, [solve('new', 1_084, -1)])).mean).toBe(1_010);
  });

  it('rounds the mean only once', async () => {
    const saved = Array.from({ length: 102 }, (_, index) => solve(`s-${index}`, 1_000, index));
    const unsaved = Array.from({ length: 102 }, (_, index) =>
      solve(`u-${index}`, index % 2 === 0 ? 1_000 : 1_001, -1 - index),
    );

    // Exactly 1000.25 ms; the unsaved ones alone have 1000.5 ms.
    expect((await statisticsWith(saved, unsaved)).mean).toBe(1_000);
  });

  it('is a DNF when every solve is one', async () => {
    const saved = longSession().map((item): Solve => ({ ...item, penalty: 'DNF' }));
    const { best, mean, dnfs, personalBestId } = await statisticsWith(saved, []);

    expect(best('SINGLE')).toBe(DNF);
    expect(mean).toBeNull();
    expect(dnfs).toBe(150);
    expect(personalBestId).toBeUndefined();
  });
});
