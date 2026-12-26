import { vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { resultMs } from '@/features/solving';

import type { CompetitionResult, CompetitionSolve, OwnCompetition } from '../api/competitionApi';

const WEEK = '2026-12-21';
const ENDS_AT = '2026-12-28T00:00:00Z';
/** The scrambles that stand for the cubes. */
export const SCRAMBLES = ["R U F'", 'L2 D B', 'F R2 U', 'D2 L B2', 'U R2 F2'];

export const solvesOf = (...times: (number | CompetitionSolve)[]): CompetitionSolve[] =>
  times.map((time) =>
    typeof time === 'number' ? { duration_ms: time * 1_000, penalty: 'NONE' } : time,
  );

export const resultOf = (
  place: number,
  username: string,
  average_ms: number | null,
  solves: CompetitionSolve[],
): CompetitionResult => ({
  place,
  average_ms,
  best_ms: Math.min(...solves.map((solve) => resultMs(solve) ?? Infinity)),
  solves,
  person: { username, display_name: username, avatar_media_id: null },
});

/** A server with the competition of a week. */
export function stubCompetition(
  own: Partial<OwnCompetition> = {},
  weeks: Record<string, CompetitionResult[]> = { [WEEK]: [] },
) {
  const state = { solves: [] as CompetitionSolve[], ...own };
  /** What the next requests to save are answered with, instead of saving. */
  const refusals: (number | 'network-error')[] = [];
  const sent: unknown[] = [];
  const offline = { results: false };

  const answer = () => {
    const number = state.solves.length + 1;
    const isDone = number > 5;
    return {
      week: WEEK,
      ends_at: ENDS_AT,
      next_cube: isDone ? null : { corners: SCRAMBLES[number - 1] },
      average_ms: isDone ? 12_340 : null,
      is_visible: true,
      place: isDone ? 2 : null,
      ...state,
    };
  };

  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const { pathname, searchParams } = new URL(String(input), 'http://localhost');
    if (pathname.endsWith('/competition/results')) {
      if (offline.results) throw new TypeError('Failed to fetch');
      const latest = Object.keys(weeks).at(-1)!;
      const week = searchParams.get('week') ?? latest;
      return jsonResponse(200, {
        week,
        ends_at: ENDS_AT,
        is_running: week === latest,
        is_first: week === Object.keys(weeks)[0],
        items: weeks[week],
      });
    }
    if (pathname.endsWith('/competition/me')) return jsonResponse(200, answer());
    if (pathname.endsWith('/competition/me/solves')) {
      const { duration_ms, penalty, ...rest } = JSON.parse(String(init!.body));
      sent.push({ duration_ms, penalty, ...rest });
      const refusal = refusals.shift();
      if (refusal === 'network-error') throw new TypeError('Failed to fetch');
      if (refusal) return jsonResponse(refusal, { detail: 'No.' });
      state.solves = [...state.solves, { duration_ms, penalty }];
      return jsonResponse(200, answer());
    }
    return jsonResponse(404, {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return { state, sent, refusals, offline };
}
