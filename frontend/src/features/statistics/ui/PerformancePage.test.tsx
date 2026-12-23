import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import type { Solve } from '@/features/solving/api/types';
import {
  createTestClient,
  resetSolvingStores,
  storedSolve,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';

import { PerformancePage } from './PerformancePage';

/** Solves a minute apart, given oldest first. */
const solves = (results: (number | 'DNF')[]): Solve[] =>
  results
    .map((result, index) =>
      storedSolve(`solve-${String(index).padStart(4, '0')}`, 'session-1', {
        duration_ms: result === 'DNF' ? 5_000 : result,
        penalty: result === 'DNF' ? 'DNF' : 'NONE',
        solved_at: new Date(Date.UTC(2026, 10, 11, 10, index)).toISOString(),
      }),
    )
    .reverse();

function renderPage() {
  const router = createMemoryRouter(
    [
      { path: '/statistics', element: <PerformancePage /> },
      { path: '/timer', element: <p>Timer page</p> },
    ],
    { initialEntries: ['/statistics'] },
  );
  const client = createTestClient();
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return client;
}

const averages = () =>
  screen.queryAllByRole('term').map((term) => [term.textContent, term.nextSibling?.textContent]);
const rows = () =>
  within(screen.getByRole('table', { hidden: true }))
    .getAllByRole('row', { hidden: true })
    .slice(1)
    .map((row) => [...row.children].slice(1).map((cell) => cell.textContent));

describe('PerformancePage', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the personal best and which solves the average covers', async () => {
    const api = stubSolvingApi();
    api.solves = solves([47_300, 45_130, 'DNF', 42_810]);
    renderPage();

    const best = await screen.findByRole('region', { name: 'Personal best' });
    expect(best).toHaveTextContent('42.81 s');
    expect(best).toHaveTextContent('Fastest of 4 solves');
    expect(within(best).getByRole('link')).toHaveAttribute(
      'href',
      '/timer/history/solve-0003?session=all',
    );
    const average = screen.getByRole('region', { name: 'Average' });
    expect(average).toHaveTextContent('45.08 s');
    expect(average).toHaveTextContent('Mean of all 3 solves with a time · 1 DNF left out');
    expect(screen.getByRole('link', { name: 'Open timer' })).toHaveAttribute('href', '/timer');
    expect(screen.getByRole('link', { name: 'Solve history' })).toHaveAttribute(
      'href',
      '/timer/history?session=all',
    );
  });

  it.each([
    [2, []],
    [20, ['Mo3', 'Ao5', 'Ao12']],
    [57, ['Mo3', 'Ao5', 'Ao12', 'Ao25', 'Ao50']],
  ])('shows the best of every average that %i solves are enough for', async (count, names) => {
    const api = stubSolvingApi();
    api.solves = solves(Array<number>(count).fill(20_000));
    renderPage();
    await screen.findByRole('region', { name: 'Personal best' });

    expect(averages()).toEqual(names.map((name) => [name, '20.00 s']));
  });

  it('takes the best averages from one session each', async () => {
    const api = stubSolvingApi();
    const [newer, older] = [solves([9_000, 9_000, 9_000]), solves([10_000, 10_000])];
    api.solves = [...newer, ...older.map((item) => ({ ...item, session_id: 'session-2' }))];
    renderPage();
    await screen.findByRole('region', { name: 'Personal best' });

    // Five solves, but no session has five.
    expect(averages()).toEqual([['Mo3', '9.00 s']]);
    expect(screen.getByText(/in a row within one session/)).toBeInTheDocument();
  });

  it.each([
    ['SECONDS', '12 s'],
    ['MILLISECONDS', '12.459 s'],
  ] as const)('shows every time in %s when the user wants that', async (time_precision, time) => {
    const api = stubSolvingApi();
    api.settings = { ...api.settings, time_precision };
    api.solves = solves([12_459, 12_459, 12_459]);
    renderPage();

    const best = await screen.findByRole('region', { name: 'Personal best' });
    await waitFor(() => expect(best).toHaveTextContent(time));
    expect(screen.getByRole('region', { name: 'Average' })).toHaveTextContent(time);
    expect(averages()).toEqual([['Mo3', time]]);
    expect(screen.getByText(`${time} · PB`)).toBeInTheDocument();
    expect(rows()).toEqual([[time], [time], [time]]);
  });

  it('draws one solve and says the same in words and in a table', async () => {
    const api = stubSolvingApi();
    api.solves = solves([42_810]);
    renderPage();

    const chart = await screen.findByRole('img', { name: /^Solve times/ });
    expect(chart).toHaveAccessibleName(/Personal best 42\.81 s, average 42\.81 s/);
    expect(within(chart).getByText('42.81 s · PB')).toBeInTheDocument();
    expect(rows()).toEqual([['42.81 s']]);
    expect(screen.getByText(/Your only solve with a time/)).toBeInTheDocument();
  });

  it('breaks the line at a DNF and marks it', async () => {
    const api = stubSolvingApi();
    api.solves = solves([20_000, 21_000, 'DNF', 19_000, 22_000]);
    renderPage();

    const chart = await screen.findByRole('img', { name: /^Solve times/ });
    const paths = [...chart.querySelectorAll('path')].map((path) => path.getAttribute('d') ?? '');
    expect(paths.filter((d) => d.includes('l6 6'))).toHaveLength(1);
    // The solve line comes first; it starts again after the DNF.
    expect(paths[0]?.match(/M/g)).toHaveLength(2);
    expect(within(screen.getByRole('list', { name: 'Legend' })).getByText('DNF')).toBeVisible();
    expect(rows()).toEqual([['22.00 s'], ['19.00 s'], ['DNF'], ['21.00 s'], ['20.00 s']]);
  });

  it('draws means of several solves when there are hundreds', async () => {
    const api = stubSolvingApi();
    api.solves = solves(Array.from({ length: 450 }, (_, index) => 30_000 - index * 10));
    renderPage();

    expect(await screen.findByText(/Each point is the mean of 5 solves/)).toBeInTheDocument();
    expect(rows()).toHaveLength(90);
    expect(rows()[0]).toEqual(['25.53 s', '25.51 s', '5', '0']);
  });

  it('asks for a first solve when none has a time', async () => {
    const api = stubSolvingApi();
    api.solves = solves(['DNF']);
    renderPage();

    expect(
      await screen.findByText('No eligible solves yet. Record a solve to review your performance.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open timer' })).toHaveAttribute('href', '/timer');
  });

  it('says that it loads', () => {
    const api = stubSolvingApi();
    api.failures['GET /statistics/trends'] = 'pending';
    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent('Loading your performance…');
  });

  it('loads again what failed', async () => {
    const api = stubSolvingApi();
    api.solves = solves([20_000]);
    api.failures['GET /statistics/trends'] = { status: 500 };
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your performance could not be loaded. Try again.',
    );

    delete api.failures['GET /statistics/trends'];
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Personal best' })).toHaveTextContent('20.00 s'),
    );
    expect(api.requests.filter(({ request }) => request.endsWith('/overview'))).toHaveLength(1);
  });

  it.each([
    ['with solves', [20_000]],
    ['without any', []],
  ])('says when it could not be updated, %s', async (_, times) => {
    const api = stubSolvingApi();
    api.solves = solves(times);
    const client = renderPage();
    await screen.findByRole('link', { name: 'Open timer' });

    api.failures['GET /statistics/overview'] = { status: 500 };
    await client.invalidateQueries({ queryKey: ['statistics'] });
    expect(await screen.findByText('Your performance could not be updated.')).toBeInTheDocument();

    delete api.failures['GET /statistics/overview'];
    api.solves = solves([18_000]);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() =>
      expect(screen.queryByText('Your performance could not be updated.')).not.toBeInTheDocument(),
    );
  });
});
