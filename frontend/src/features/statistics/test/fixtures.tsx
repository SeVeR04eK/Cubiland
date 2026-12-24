import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, type InitialEntry, RouterProvider } from 'react-router';

import type { Solve } from '@/features/solving';
import { createTestClient, storedSolve } from '@/features/solving/test/fixtures';
import { Toaster } from '@/shared/ui';

import { BestAveragePage } from '../ui/BestAveragePage';
import { PerformancePage } from '../ui/PerformancePage';
import { SolveHistoryPage } from '../ui/SolveHistoryPage';
import { StatisticsLayout } from '../ui/StatisticsLayout';

/** Solves a minute apart, given oldest first and returned as the API lists them. */
export const solvesOf = (results: (number | 'DNF')[], sessionId = 'main'): Solve[] =>
  results
    .map((result, index) =>
      storedSolve(`${sessionId}-${index + 1}`, sessionId, {
        duration_ms: result === 'DNF' ? 5_000 : result,
        penalty: result === 'DNF' ? 'DNF' : 'NONE',
        solved_at: new Date(2026, 10, 11, 10, index).toISOString(),
      }),
    )
    .reverse();

/** The pages of the statistics with their addresses. */
export function renderStatistics(path: InitialEntry = '/statistics') {
  const router = createMemoryRouter(
    [
      {
        path: '/statistics',
        element: <StatisticsLayout />,
        children: [
          { index: true, element: <PerformancePage /> },
          {
            path: 'history',
            element: <SolveHistoryPage />,
            children: [{ path: ':solveId', element: null }],
          },
        ],
      },
      { path: '/statistics/:average', element: <BestAveragePage /> },
      { path: '/timer', element: <p>Timer page</p> },
    ],
    { initialEntries: [path] },
  );
  const client = createTestClient();
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  const address = () => router.state.location.pathname + router.state.location.search;
  return { client, router, address };
}
