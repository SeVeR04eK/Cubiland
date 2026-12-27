import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, type InitialEntry, RouterProvider } from 'react-router';
import { expect, vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { DEFAULT_TIMER_SETTINGS, type UserSettings } from '@/features/settings';
import { type Puzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { Toaster } from '@/shared/ui';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import type {
  ImportedSolve,
  Solve,
  SolveSession,
  TimeDistribution,
  TimedSolve,
} from '../api/types';
import {
  byNewest,
  calculateMetric,
  calculateStatistics,
  DNF,
  METRICS,
  resultOf,
} from '../lib/averages';
import { stepTimes } from '../lib/steps';
import { useSelectedSession } from '../model/selectedSession';
import { useTimeEntry } from '../model/timeEntry';
import { useUnsavedSolves } from '../model/unsavedSolves';
import { fastestOf } from '../model/useSessionStatistics';
import { useVisitorSolves } from '../model/visitorSolves';
import { TimerPage } from '../ui/TimerPage';

const DATE = '2026-12-22T10:00:00Z';

export function session(id: string, name: string, puzzle: Puzzle = USUAL_PUZZLE): SolveSession {
  return {
    id,
    name,
    folder: null,
    puzzle,
    solve_count: 0,
    best_ms: null,
    last_solved_at: null,
    created_at: DATE,
    updated_at: DATE,
  };
}

export function storedSolve(id: string, sessionId: string, changes: Partial<Solve> = {}): Solve {
  return {
    id,
    session_id: sessionId,
    duration_ms: 12_340,
    step_ends_ms: null,
    penalty: 'NONE',
    scramble: "R U R'",
    note: null,
    reconstruction: null,
    solved_at: DATE,
    created_at: DATE,
    updated_at: DATE,
    ...changes,
  };
}

const toResult = (value: number | null | undefined) =>
  value == null ? null : { is_dnf: value === DNF, time_ms: value === DNF ? null : value };

/** What the API says about the solves of a session. */
function summaryOf(solves: Solve[]) {
  const best = fastestOf(solves);
  return {
    solve_count: solves.length,
    best_ms: best ? resultOf(best) : null,
    last_solved_at: solves.toSorted(byNewest)[0]?.solved_at ?? null,
  };
}

/** The mean leaves out the DNFs. */
function meanOf(solves: Solve[]) {
  const times = solves.map(resultOf).filter((result) => result !== DNF);
  const total = times.reduce((sum, time) => sum + time, 0);
  return {
    mean: times.length > 0 ? Math.floor(total / times.length + 0.5) : null,
    dnfs: solves.length - times.length,
    total,
  };
}

type Rule = (typeof METRICS)[number];

/** The best solves in a row of a metric. They are always of one session. */
function bestRangeOf(rule: Rule, solves: Solve[]) {
  const newestFirst = solves.toSorted(byNewest);
  let best: { total: number; range: Solve[]; counting: Solve[] } | undefined;
  for (const id of new Set(newestFirst.map((solve) => solve.session_id))) {
    const own = newestFirst.filter((solve) => solve.session_id === id);
    for (let start = 0; start + rule.solves <= own.length; start += 1) {
      const range = own.slice(start, start + rule.solves);
      const ranked = range.toSorted((a, b) => resultOf(a) - resultOf(b));
      const counting = ranked.slice(rule.trim, ranked.length - rule.trim);
      // Not rounded, as in the API. A DNF makes it infinite.
      const total = counting.reduce((sum, solve) => sum + resultOf(solve), 0);
      if (!best || total < best.total) best = { total, range, counting };
    }
  }
  if (!best) return undefined;
  const result = toResult(calculateMetric(best.range.map(resultOf), rule).current)!;
  return { ...best, result };
}

/** Each range is five seconds long, which the API decides by the times. */
function distributionOf(solves: Solve[]): TimeDistribution | null {
  const times = solves.map(resultOf).filter((result) => result !== DNF);
  if (times.length === 0) return null;
  const step_ms = 5_000;
  const [first, last] = [Math.min(...times), Math.max(...times)].map((time) =>
    Math.floor(time / step_ms),
  ) as [number, number];
  return {
    step_ms,
    ranges: Array.from({ length: last - first + 1 }, (_, index) => {
      const from_ms = (first + index) * step_ms;
      const to_ms = from_ms + step_ms;
      const solve_count = times.filter((time) => time >= from_ms && time < to_ms).length;
      return { from_ms, to_ms, solve_count };
    }),
  };
}

function statisticsOf(kind: string | undefined, solves: Solve[]): unknown {
  const { mean, dnfs, total: total_ms } = meanOf(solves);
  const solve_count = solves.length;
  if (kind === 'overview') {
    const best = fastestOf(solves);
    return {
      solve_count,
      dnf_count: dnfs,
      total_ms,
      personal_best: best
        ? { solve_id: best.id, time_ms: resultOf(best), solved_at: best.solved_at }
        : null,
      mean_ms: mean,
    };
  }
  if (kind === 'times') {
    // An average never mixes sessions. The newest session has the current ones.
    const newest = solves.toSorted(byNewest)[0]?.session_id;
    const current = calculateStatistics(solves.filter((solve) => solve.session_id === newest));
    return {
      solve_count,
      mean_ms: mean,
      metrics: METRICS.map((rule, index) => {
        const best = bestRangeOf(rule, solves);
        return {
          metric: rule.metric,
          current: toResult(current[index]?.current),
          best: best
            ? {
                ...best.result,
                session_id: best.range[0]!.session_id,
                first_solved_at: best.range.at(-1)!.solved_at,
                last_solved_at: best.range[0]!.solved_at,
              }
            : null,
        };
      }),
      distribution: distributionOf(solves),
    };
  }
  const size = Math.ceil(solve_count / 100);
  const oldestFirst = solves.toSorted((a, b) => Date.parse(a.solved_at) - Date.parse(b.solved_at));
  const points = [];
  for (let start = 0; start < solve_count; start += size) {
    const group = oldestFirst.slice(start, start + size);
    const best = fastestOf(group);
    const { mean: mean_ms, dnfs: dnf_count } = meanOf(group);
    points.push({
      first_solved_at: group[0]!.solved_at,
      last_solved_at: group.at(-1)!.solved_at,
      solve_count: group.length,
      dnf_count,
      mean_ms,
      best_ms: best ? resultOf(best) : null,
      ...averagesAt(group.at(-1)!, oldestFirst),
    });
  }
  return { points };
}

/** Each average of a session that ends with a solve, such as `ao12`. */
function averagesAt(last: Solve, oldestFirst: Solve[]) {
  const own = oldestFirst.slice(0, oldestFirst.indexOf(last) + 1);
  const results = own
    .filter((solve) => solve.session_id === last.session_id)
    .map(resultOf)
    .reverse();
  return Object.fromEntries(
    METRICS.map((rule) => [
      rule.metric.toLowerCase(),
      toResult(calculateMetric(results, rule).current),
    ]),
  );
}

/** The solves of the best average, as the API finds them. */
function bestSolvesOf(metric: string | undefined, solves: Solve[]): unknown {
  const best = bestRangeOf(
    METRICS.find((item) => item.metric === metric)!,
    solves,
  );
  return {
    metric,
    result: best?.result ?? null,
    solves: (best?.range ?? [])
      .map((solve) => ({ ...solve, is_left_out: !best!.counting.includes(solve) }))
      .reverse(),
  };
}

type Failure = { status: number; field?: string } | 'network-error' | 'pending';

/** The solves of each month in UTC, the newest first. */
function monthsOf(solves: Solve[]) {
  const names = [...new Set(solves.map(({ solved_at }) => solved_at.slice(0, 7)))];
  return names
    .sort()
    .reverse()
    .map((month) => {
      const ofMonth = solves.filter(({ solved_at }) => solved_at.startsWith(month));
      const times = ofMonth.map(resultOf).filter((time) => time !== DNF);
      const total = times.reduce((sum, time) => sum + time, 0);
      return {
        month,
        solve_count: ofMonth.length,
        dnf_count: ofMonth.length - times.length,
        mean_ms: times.length > 0 ? Math.round(total / times.length) : null,
        best_ms: times.length > 0 ? Math.min(...times) : null,
      };
    });
}

/** Those of the solves with as many steps as the newest that has any. */
function stepsOf(solves: Solve[]) {
  const all = solves
    .toSorted(byNewest)
    .map(stepTimes)
    .filter((times) => times.length > 0);
  const same = all.filter((times) => times.length === all[0]!.length);
  return {
    solve_count: same.length,
    steps: (all[0] ?? []).map((_, step) => {
      const times = same.map((lengths) => lengths[step]!);
      return {
        mean_ms: Math.round(times.reduce((sum, time) => sum + time, 0) / times.length),
        best_ms: Math.min(...times),
      };
    }),
  };
}

/**
 * A small solving API that keeps its data in memory. Requests listed in
 * failures, such as "POST /solves", fail until they are taken out again.
 */
export function stubSolvingApi(sessions = [session('session-1', 'Session 1')]) {
  const held = new Map<string, Promise<void>>();
  const api = {
    /** Newest first, as the API lists them. */
    sessions,
    solves: [] as Solve[],
    settings: DEFAULT_TIMER_SETTINGS as typeof DEFAULT_TIMER_SETTINGS & Partial<UserSettings>,
    /** The parts that the server has switched on. */
    features: {} as Record<string, boolean>,
    failures: {} as Record<string, Failure>,
    goals: new Map<string, number>(),
    requests: [] as { request: string; body?: unknown }[],
    /** Leaves requests like this one without an answer until the returned function is called. */
    hold(request: string): () => void {
      let release = () => {};
      const answer = new Promise<void>((resolve) => (release = resolve));
      held.set(request, answer);
      return () => {
        if (held.get(request) === answer) held.delete(request);
        release();
      };
    },
  };

  /** Whether a request is about a solve: with a session or a cube in it. */
  const isOf = (query: URLSearchParams, usual: Puzzle | null) => {
    const sessionId = query.get('session_id');
    const puzzle = sessionId ? null : (query.get('puzzle') ?? usual);
    return ({ session_id }: Solve) =>
      (!sessionId || session_id === sessionId) &&
      (!puzzle || api.sessions.find(({ id }) => id === session_id)?.puzzle === puzzle);
  };

  function answer(method: string, path: string, query: URLSearchParams, body: unknown): Response {
    if (path === '/features') return jsonResponse(200, api.features);
    if (path === '/users/me/settings') {
      if (method === 'PATCH')
        api.settings = { ...api.settings, ...(body as Partial<UserSettings>) };
      return jsonResponse(200, api.settings);
    }
    const [, collection, id, metric] = path.split('/');
    if (collection === 'solve-session-folders') {
      const { folder, to_folder } = body as { folder: string; to_folder: string | null };
      const inside = api.sessions.filter((item) => item.folder === folder);
      for (const item of inside) item.folder = to_folder;
      return jsonResponse(inside.length > 0 ? 204 : 404);
    }
    if (collection === 'solve-sessions') {
      const found = api.sessions.find((item) => item.id === id);
      if (method === 'GET') {
        if (api.sessions.length === 0) api.sessions = [session('session-new', 'Session 1')];
        const items = api.sessions.map((item) => ({
          ...item,
          ...summaryOf(api.solves.filter((solve) => solve.session_id === item.id)),
        }));
        return jsonResponse(200, {
          items,
          pagination: { limit: 100, offset: 0, total: items.length },
        });
      }
      const { name, puzzle } = (body ?? {}) as { name: string; puzzle: Puzzle };
      if (method === 'POST') {
        const created = session(`session-${api.sessions.length + 1}`, name, puzzle);
        api.sessions = [created, ...api.sessions];
        return jsonResponse(201, created);
      }
      if (!found) return jsonResponse(404);
      if (method === 'PATCH') return jsonResponse(200, Object.assign(found, body));
      api.sessions = api.sessions.filter((item) => item.id !== id);
      api.solves = api.solves.filter((solve) => solve.session_id !== id);
      return jsonResponse(204);
    }

    if (path.startsWith('/progression/goals')) {
      const kind = metric ?? '';
      if (method === 'PUT') api.goals.set(kind, (body as { target: number }).target);
      if (method === 'DELETE') api.goals.delete(kind);
      if (method !== 'GET') return jsonResponse(204);
      const items = [...api.goals].map(([kind, target]) => ({ kind, target, set_at: DATE }));
      return jsonResponse(200, { items });
    }

    if (collection === 'statistics') {
      const solves = api.solves.filter(isOf(query, USUAL_PUZZLE));
      if (id === 'steps') return jsonResponse(200, stepsOf(solves));
      if (id === 'months') return jsonResponse(200, { months: monthsOf(solves) });
      return jsonResponse(200, metric ? bestSolvesOf(metric, solves) : statisticsOf(id, solves));
    }

    if (method === 'GET' && !id) {
      const isWanted = isOf(query, null);
      const [from, to] = [query.get('from'), query.get('to')];
      const all = api.solves.filter(
        (solve) =>
          isWanted(solve) &&
          (!from || Date.parse(solve.solved_at) >= Date.parse(from)) &&
          (!to || Date.parse(solve.solved_at) <= Date.parse(to)),
      );
      if (query.get('sort_order') === 'asc') all.reverse();
      const [limit, offset] = [Number(query.get('limit')), Number(query.get('offset'))];
      return jsonResponse(200, {
        items: all.slice(offset, offset + limit),
        pagination: { limit, offset, total: all.length },
      });
    }
    if (method === 'POST' && id === 'import') {
      const { session_id, solves } = body as { session_id: string; solves: ImportedSolve[] };
      const isKnown = (solve: ImportedSolve) =>
        api.solves.some(
          (item) =>
            item.duration_ms === solve.duration_ms &&
            Date.parse(item.solved_at) === Date.parse(solve.solved_at),
        );
      const added = solves
        .filter((solve) => !isKnown(solve))
        .map((solve) => storedSolve(crypto.randomUUID(), session_id, solve));
      api.solves = [...api.solves, ...added].sort(byNewest);
      return jsonResponse(200, { added: added.length });
    }
    if (id) {
      const solve = api.solves.find((item) => item.id === id);
      if (!solve) return jsonResponse(404);
      if (method === 'PATCH') Object.assign(solve, body);
      if (method !== 'DELETE') return jsonResponse(200, solve);
      api.solves = api.solves.filter((item) => item.id !== id);
      return jsonResponse(204);
    }
    const sent = body as TimedSolve & { session_id: string };
    const existing = api.solves.find((item) => item.id === sent.id);
    if (existing) return jsonResponse(200, existing);
    if (!api.sessions.some((item) => item.id === sent.session_id)) {
      return failed({ status: 422, field: 'session_id' });
    }
    const created = storedSolve(sent.id, sent.session_id, sent);
    api.solves = [created, ...api.solves];
    return jsonResponse(201, created);
  }

  const failed = ({ status, field }: { status: number; field?: string }) =>
    jsonResponse(status, {
      error: {
        code: 'error',
        message: 'Failed',
        details: field ? [{ field, message: 'Not found' }] : [],
      },
    });

  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init) => {
      const url = new URL(String(input), 'http://localhost');
      const method = init?.method ?? 'GET';
      const path = url.pathname.replace('/api/v1', '');
      const request = `${method} ${path}`;
      const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
      api.requests.push({ request, body });
      const failure = api.failures[request];
      if (failure === 'pending') return new Promise(() => {});
      if (failure === 'network-error') return Promise.reject(new TypeError('Failed to fetch'));
      const respond = () =>
        failure ? failed(failure) : answer(method, path, url.searchParams, body);
      return held.get(request)?.then(respond) ?? Promise.resolve(respond());
    }),
  );
  return api;
}

/** The width of a phone, or with false that of a desktop. */
export function stubPhone(isPhone = true): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: isPhone && query.includes('max-width'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

export function resetSolvingStores(): void {
  localStorage.clear();
  useUnsavedSolves.setState({ solves: [], saving: false, failed: [] });
  useVisitorSolves.setState({ solves: [] });
  useSelectedSession.setState({ userId: null, sessionId: null, puzzle: USUAL_PUZZLE });
  useTimeEntry.setState({ isTyped: false });
  useToastStore.setState({ toasts: [] });
}

export function createTestClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

export function renderTimer(path: InitialEntry = '/timer') {
  const router = createMemoryRouter(
    [
      { path: '/timer', element: <TimerPage /> },
      { path: '/statistics/history', element: <p>History</p> },
      { path: '/login', element: <p>Sign-in page</p> },
      { path: '/register', element: <p>Registration page</p> },
    ],
    { initialEntries: [path] },
  );
  const client = createTestClient();
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { router, client, ...view };
}

/** An input event with the time it happened, which the timer measures with. */
function press(type: 'keyDown' | 'keyUp', time: number) {
  const event = new KeyboardEvent(type.toLowerCase(), {
    code: 'Space',
    key: ' ',
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, 'timeStamp', { value: time });
  fireEvent(document.activeElement ?? document.body, event);
  return event;
}

export const holdSpace = (time = 0) => press('keyDown', time);
export const releaseSpace = (time = 0) => press('keyUp', time);

/** The clock has turned green: releasing it starts the solve. */
export const untilArmed = () =>
  waitFor(() => expect(screen.getByRole('timer')).toHaveAttribute('data-phase', 'armed'));

/** Holds the spacebar until the timer is armed, solves, and stops it. */
export async function timeSolve(durationMs: number) {
  await screen.findByRole('timer');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Start solve' })).toHaveAttribute(
      'aria-disabled',
      'false',
    ),
  );
  holdSpace();
  await untilArmed();
  releaseSpace(1_000);
  await act(async () => {
    holdSpace(1_000 + durationMs);
    releaseSpace(1_000 + durationMs + 50);
  });
}
