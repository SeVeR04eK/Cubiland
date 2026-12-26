import type { ChosenMoves, NewAttempt, SlowCase } from '@/features/algorithms';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, type InitialEntry, RouterProvider } from 'react-router';
import { vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { DEFAULT_TIMER_SETTINGS } from '@/features/settings';
import { createTestClient } from '@/features/solving/test/fixtures';
import { Toaster } from '@/shared/ui';

import type { DrillResult, NewDrillResult } from '../api/types';
import { DrillPage } from '../ui/DrillPage';
import { DrillResultPage } from '../ui/DrillResultPage';
import { PracticePage } from '../ui/PracticePage';

export function storedResult(changes: Partial<DrillResult> = {}): DrillResult {
  return {
    id: 'result-1',
    drill: 'WHITE_CROSS',
    case_id: null,
    attempt_count: 3,
    success_count: 2,
    average_ms: null,
    finished_at: '2026-12-24T10:00:00Z',
    created_at: '2026-12-24T10:00:00Z',
    ...changes,
  };
}

/** The practice API with its results in memory. It fails for as long as "fails" is set. */
export function stubPracticeApi(results: DrillResult[] = []) {
  const api = {
    results,
    saved: [] as NewDrillResult[],
    /** The single times of algorithms, by the path they were sent to. */
    attempts: [] as (Omit<NewAttempt, 'caseId'> & { path: string })[],
    slowest: [] as SlowCase[],
    choices: [] as ChosenMoves[],
    fails: false,
    /** Holds back the answers to the single times until it is done. */
    pause: Promise.resolve(),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'http://localhost').pathname.replace('/api/v1', '');
      if (path === '/users/me/settings') return jsonResponse(200, DEFAULT_TIMER_SETTINGS);
      if (api.fails) return jsonResponse(500);
      if (path.endsWith('/attempts') && init?.method === 'POST') {
        await api.pause;
        const attempt = JSON.parse(String(init.body)) as Omit<NewAttempt, 'caseId'>;
        if (!api.attempts.some(({ id }) => id === attempt.id))
          api.attempts.push({ path, ...attempt });
        return jsonResponse(201, attempt);
      }
      if (path === '/algorithms/choices') return jsonResponse(200, { items: api.choices });
      if (path === '/algorithms/slowest') return jsonResponse(200, { items: api.slowest });
      if (path === '/practice/results/latest') return jsonResponse(200, { items: api.results });
      if (path === '/practice/results' && init?.method === 'POST') {
        const sent = JSON.parse(String(init.body)) as NewDrillResult;
        api.saved.push(sent);
        const stored = storedResult(sent);
        api.results = [...api.results.filter(({ drill }) => drill !== sent.drill), stored];
        return jsonResponse(201, stored);
      }
      return jsonResponse(404);
    }),
  );
  return api;
}

export function renderPractice(path: InitialEntry = '/practice') {
  const router = createMemoryRouter(
    [
      { path: '/practice/:drill?', element: <PracticePage /> },
      { path: '/practice/:drill/run', element: <DrillPage /> },
      { path: '/practice/:drill/result', element: <DrillResultPage /> },
      { path: '/timer', element: <p>Timer page</p> },
      { path: '/register', element: <p>Registration page</p> },
      { path: '/login', element: <p>Sign-in page</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={createTestClient()}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return router;
}
