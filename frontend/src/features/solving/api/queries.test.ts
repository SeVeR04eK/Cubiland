import { describe, expect, it } from 'vitest';

import { createTestClient, storedSolve } from '../test/fixtures';
import { overviewQuery, recentSolvesQuery, showSavedSolve } from './queries';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 12, minute)).toISOString();
const solve = (id: string, minute: number, duration_ms = 13_000) =>
  storedSolve(id, 'session-1', { duration_ms, solved_at: at(minute) });

/** A session of 150 solves, of which the two newest are loaded. */
function longSession() {
  const client = createTestClient();
  client.setQueryData(recentSolvesQuery('session-1').queryKey, {
    items: [solve('newest', 20), solve('older', 10)],
    pagination: { limit: 2, offset: 0, total: 150 },
  });
  const { queryKey } = overviewQuery('session-1');
  client.setQueryData(queryKey, {
    solve_count: 150,
    dnf_count: 0,
    total_ms: 151_424,
    personal_best: null,
    mean_ms: 1_009,
  });
  return { client, overview: () => client.getQueryData(queryKey) };
}

describe('showSavedSolve', () => {
  it('counts a new solve at once, with the exact mean', () => {
    const { client, overview } = longSession();

    showSavedSolve(client, solve('new', 30, 1_084));

    expect(overview()).toMatchObject({ solve_count: 151, total_ms: 152_508, mean_ms: 1_010 });
  });

  it.each([
    ['is loaded', solve('older', 10)],
    ['is older than the loaded ones', solve('retried', 5)],
  ])('counts no solve twice that %s and may have been stored before', (_, retried) => {
    const { client, overview } = longSession();

    showSavedSolve(client, retried);

    expect(overview()).toBeUndefined();
  });
});
