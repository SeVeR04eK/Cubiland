import { QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { createTestClient } from '@/features/solving/test/fixtures';

import { resultOf, solvesOf, stubCompetition } from '../test/fixtures';
import { CompetitionPage } from './CompetitionPage';

const { drawResult } = vi.hoisted(() => ({ drawResult: vi.fn(async () => {}) }));
vi.mock('@/features/sharing/lib/resultPicture', () => ({ drawResult, SIDE: 1080 }));

const PATH = '/community/competition';

const renderPage = (path = PATH) =>
  renderRoutes(
    [
      {
        path: PATH,
        element: (
          <QueryClientProvider client={createTestClient()}>
            <CompetitionPage />
          </QueryClientProvider>
        ),
      },
    ],
    path,
  );

const RESULTS = [
  resultOf(1, 'fast', 9_000, solvesOf(9, 8, 10, 9, 9)),
  resultOf(
    2,
    'speedy',
    null,
    solvesOf(12, { duration_ms: 9_000, penalty: 'DNF' }, 13, 14, {
      duration_ms: 11_000,
      penalty: 'DNF',
    }),
  ),
];

const rows = async () =>
  within(await screen.findByRole('table', { name: 'Results' }))
    .getAllByRole('row')
    .slice(1);

describe('CompetitionPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows visitors the results and how to take part', async () => {
    setAuthState('anonymous');
    stubCompetition({}, { '2026-12-21': RESULTS });
    renderPage();

    const [first, second] = await rows();
    expect(first).toHaveTextContent('9.00 (8.00) (10.00) 9.00 9.00');
    expect(within(first!).getByRole('link', { name: 'fast' })).toHaveAttribute(
      'href',
      '/people/fast',
    );
    expect(second).toHaveTextContent('(12.00) DNF 13.00 14.00 (DNF)');
    expect(within(second!).getAllByRole('cell').at(-1)).toHaveTextContent('DNF');
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByText(/It ends on 2\d December at \d\d:00/)).toBeVisible();
  });

  it('lets a user begin', async () => {
    setAuthState('authenticated');
    stubCompetition();
    renderPage();

    expect(await screen.findByRole('link', { name: 'Start solving' })).toHaveAttribute(
      'href',
      '/community/competition/solve',
    );
    expect(await screen.findByText('Nobody has a result yet. Be the first.')).toBeVisible();
  });

  it('lets a user go on', async () => {
    setAuthState('authenticated');
    stubCompetition({ solves: solvesOf(12, 13) });
    renderPage();

    expect(await screen.findByRole('link', { name: 'Go on solving' })).toBeVisible();
    expect(screen.getByText(/You have done 2 of 5 solves/)).toBeVisible();
  });

  it('names the own place and marks the own row', async () => {
    setAuthState('authenticated');
    stubCompetition(
      { solves: solvesOf(12, 12, 12, 12, 12), average_ms: null },
      { '2026-12-21': RESULTS },
    );
    renderPage();

    expect(await screen.findByText('2nd')).toBeVisible();
    expect(screen.getByText(/with an average of DNF/)).toBeVisible();
    expect((await rows())[1]).toHaveTextContent('you');
    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  });

  it('makes a picture of a complete result, without the scrambles', async () => {
    setAuthState('authenticated');
    stubCompetition({ solves: solvesOf(12, 9, 13, 12.02, 14) });
    renderPage();

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Share' }));

    expect(drawResult).toHaveBeenLastCalledWith(expect.anything(), {
      title: 'Weekly competition, 2nd place',
      puzzle: 'CUBE_3',
      time: '12.34',
      solves: ['12.00', '(9.00)', '13.00', '12.02', '(14.00)'].map((time) => ({
        time,
        scramble: null,
      })),
      date: 'Week of 21 December 2026',
    });
  });

  it('tells users with a private profile why they have no place', async () => {
    setAuthState('authenticated');
    stubCompetition({ solves: solvesOf(12, 12, 12, 12, 12), is_visible: false, place: null });
    renderPage();

    expect(await screen.findByText('12.34')).toBeVisible();
    expect(screen.getByRole('link', { name: 'account page' })).toHaveAttribute('href', '/account');
  });

  it('goes back to earlier weeks and forward again', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-06T12:00:00Z') });
    try {
      setAuthState('authenticated');
      stubCompetition({}, { '2026-12-21': RESULTS, '2026-12-28': [], '2027-01-04': [] });
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Week before' }));
      expect(await screen.findByRole('heading', { name: /28 December/ })).toBeVisible();
      expect(screen.getByText('This competition is over.')).toBeVisible();
      expect(screen.getByText('Nobody took part that week.')).toBeVisible();
      expect(screen.queryByRole('link', { name: 'Start solving' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Week before' }));
      expect(await rows()).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Week before' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Week after' }));
      await user.click(await screen.findByRole('button', { name: 'This week' }));
      expect(await screen.findByRole('link', { name: 'Start solving' })).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it('can be loaded again', async () => {
    setAuthState('anonymous');
    const { offline } = stubCompetition({}, { '2026-12-21': RESULTS });
    offline.results = true;
    renderPage();

    const again = await screen.findByRole('button', { name: 'Load it again' });
    offline.results = false;
    await userEvent.setup().click(again);

    expect(await rows()).toHaveLength(2);
  });
});
