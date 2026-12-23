import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { Toaster } from '@/shared/ui';

import type { Solve, SolveSession, TimedSolve } from '../api/types';
import { useSelectedSession } from '../model/selectedSession';
import { useUnsavedSolves } from '../model/unsavedSolves';
import { useVisitorSolves } from '../model/visitorSolves';
import styles from '../ui/Timer.module.css';
import { TimerPage } from '../ui/TimerPage';

const DATE = '2026-12-22T10:00:00Z';

export function session(id: string, name: string): SolveSession {
  return { id, name, solve_count: 0, created_at: DATE, updated_at: DATE };
}

export function storedSolve(id: string, sessionId: string, changes: Partial<Solve> = {}): Solve {
  return {
    id,
    session_id: sessionId,
    duration_ms: 12_340,
    penalty: 'NONE',
    scramble: "R U R'",
    solved_at: DATE,
    created_at: DATE,
    updated_at: DATE,
    ...changes,
  };
}

type Failure = { status: number; field?: string } | 'network-error' | 'pending';

/**
 * A small solving API that keeps its data in memory. Requests listed in
 * failures, such as "POST /solves", fail until they are taken out again.
 */
export function stubSolvingApi(sessions = [session('session-1', 'Session 1')]) {
  const api = {
    /** Newest first, as the API lists them. */
    sessions,
    solves: [] as Solve[],
    failures: {} as Record<string, Failure>,
    requests: [] as { request: string; body?: unknown }[],
  };

  function answer(method: string, path: string, query: URLSearchParams, body: unknown): Response {
    const [, collection, id] = path.split('/');
    if (collection === 'solve-sessions') {
      const found = api.sessions.find((item) => item.id === id);
      if (method === 'GET') {
        if (api.sessions.length === 0) api.sessions = [session('session-new', 'Session 1')];
        const items = api.sessions.map((item) => ({
          ...item,
          solve_count: api.solves.filter((solve) => solve.session_id === item.id).length,
        }));
        return jsonResponse(200, {
          items,
          pagination: { limit: 100, offset: 0, total: items.length },
        });
      }
      const { name } = (body ?? {}) as { name: string };
      if (method === 'POST') {
        const created = session(`session-${api.sessions.length + 1}`, name);
        api.sessions = [created, ...api.sessions];
        return jsonResponse(201, created);
      }
      if (!found) return jsonResponse(404);
      if (method === 'PATCH') return jsonResponse(200, Object.assign(found, { name }));
      api.sessions = api.sessions.filter((item) => item.id !== id);
      api.solves = api.solves.filter((solve) => solve.session_id !== id);
      return jsonResponse(204);
    }

    if (method === 'GET') {
      const all = api.solves.filter((solve) => solve.session_id === query.get('session_id'));
      return jsonResponse(200, {
        items: all.slice(0, Number(query.get('limit'))),
        pagination: { limit: Number(query.get('limit')), offset: 0, total: all.length },
      });
    }
    if (method === 'PATCH') {
      const solve = api.solves.find((item) => item.id === id);
      return solve ? jsonResponse(200, Object.assign(solve, body)) : jsonResponse(404);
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
      return Promise.resolve(
        failure ? failed(failure) : answer(method, path, url.searchParams, body),
      );
    }),
  );
  return api;
}

export function resetSolvingStores(): void {
  localStorage.clear();
  useUnsavedSolves.setState({ solves: [], saving: false });
  useVisitorSolves.setState({ solves: [] });
  useSelectedSession.setState({ userId: null, sessionId: null });
}

export function createTestClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

export function renderTimer() {
  const router = createMemoryRouter(
    [
      { path: '/timer', element: <TimerPage /> },
      { path: '/login', element: <p>Sign-in page</p> },
    ],
    { initialEntries: ['/timer'] },
  );
  const view = render(
    <QueryClientProvider client={createTestClient()}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { router, ...view };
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
  waitFor(() => expect(screen.getByRole('timer')).toHaveClass(String(styles.armed)));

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
