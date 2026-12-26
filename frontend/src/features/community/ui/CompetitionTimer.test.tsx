import { QueryClientProvider } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { returnToTab } from '@/features/learning/test/fixtures';
import { createTestClient, resetSolvingStores, timeSolve } from '@/features/solving/test/fixtures';
import { Toaster } from '@/shared/ui';

import { SCRAMBLES, solvesOf, stubCompetition } from '../test/fixtures';
import { CompetitionTimer } from './CompetitionTimer';

// jsdom has no web workers. The fixtures have the moves in place of the cube.
vi.mock('@/features/solving/lib/scrambleTo', () => ({
  scrambleTo: async ({ corners }: { corners: string }) => corners,
}));

const renderTimer = () =>
  renderRoutes(
    [
      {
        path: '/community/competition/solve',
        element: (
          <QueryClientProvider client={createTestClient()}>
            <CompetitionTimer />
            <Link to="/elsewhere">Elsewhere</Link>
            <Toaster />
          </QueryClientProvider>
        ),
      },
      { path: '/community/competition', element: <p>All results</p> },
      { path: '/elsewhere', element: <p>Another page</p> },
    ],
    '/community/competition/solve',
  );

const scramble = () =>
  screen.getByRole('heading', { name: 'Scramble' }).nextElementSibling?.textContent?.trim();
const untilCube = (number: number) => waitFor(() => expect(scramble()).toBe(SCRAMBLES[number - 1]));
const solves = () =>
  within(screen.getByRole('complementary', { name: 'Your solves' }))
    .getAllByRole('listitem')
    .map((row) => row.lastElementChild!.textContent);

describe('CompetitionTimer', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('takes the user through the cubes one after the other', async () => {
    const { sent } = stubCompetition({ solves: solvesOf(12, 13, 14) });
    const user = userEvent.setup();
    renderTimer();
    await screen.findByRole('timer');
    await untilCube(4);
    // The cube is given, so there is no other one to choose.
    expect(screen.queryByRole('button', { name: /new scramble|skip/i })).not.toBeInTheDocument();

    await timeSolve(15_000);
    // The next cube is not known before this solve is saved.
    expect(scramble()).toBe(SCRAMBLES[3]);
    expect(sent).toEqual([]);
    await user.click(screen.getByRole('button', { name: '+2' }));
    await user.click(screen.getByRole('button', { name: 'Save 15.00 s' }));

    await untilCube(5);
    expect(solves()).toEqual(['12.00', '13.00', '14.00', '17.00+', '–']);
    expect(screen.getByText('Solve 4 of 5 is saved.')).toBeVisible();

    await timeSolve(16_000);
    await user.click(screen.getByRole('button', { name: 'Save 16.00 s' }));

    expect(await screen.findByText('All results')).toBeVisible();
    expect(sent).toEqual([
      { week: '2026-12-21', number: 4, duration_ms: 15_000, penalty: 'PLUS_TWO' },
      { week: '2026-12-21', number: 5, duration_ms: 16_000, penalty: 'NONE' },
    ]);
  });

  it('has an impossible time repeated', async () => {
    const { sent } = stubCompetition();
    renderTimer();
    await screen.findByRole('timer');
    await untilCube(1);

    await timeSolve(2_000);

    expect(screen.getByText(/That was under 2.50 seconds and does not count/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument();

    await timeSolve(12_000);
    expect(screen.getByRole('button', { name: 'Save 12.00 s' })).toBeVisible();
    expect(sent).toEqual([]);
  });

  it('keeps a solve that could not be sent', async () => {
    const { refusals, sent } = stubCompetition();
    refusals.push('network-error');
    const user = userEvent.setup();
    renderTimer();
    await screen.findByRole('timer');
    await untilCube(1);

    await timeSolve(12_000);
    await user.click(screen.getByRole('button', { name: 'Save 12.00 s' }));
    expect(await screen.findByText(/This solve is not saved yet/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Save 12.00 s' }));
    await untilCube(2);
    expect(sent).toHaveLength(2);
  });

  it('says when a solve does not count any more', async () => {
    const { refusals } = stubCompetition();
    refusals.push(409);
    const user = userEvent.setup();
    renderTimer();
    await screen.findByRole('timer');
    await untilCube(1);

    await timeSolve(12_000);
    await user.click(screen.getByRole('button', { name: 'Save 12.00 s' }));

    expect((await screen.findAllByText('This solve does not count'))[0]).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument();
  });

  it('asks before a solve is left behind', async () => {
    const { sent } = stubCompetition();
    const user = userEvent.setup();
    renderTimer();
    await screen.findByRole('timer');
    await untilCube(1);
    await timeSolve(12_000);

    await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
    const dialog = await screen.findByRole('dialog');
    await act(() => user.click(within(dialog).getByRole('button', { name: 'Save and leave' })));

    expect(await screen.findByText('Another page')).toBeVisible();
    await waitFor(() => expect(sent).toHaveLength(1));
  });

  it('stays until a solve is saved, also when the last one is saved while leaving', async () => {
    const { refusals, sent } = stubCompetition({ solves: solvesOf(12, 13, 14, 15) });
    refusals.push('network-error');
    const user = userEvent.setup();
    renderTimer();
    await screen.findByRole('timer');
    await untilCube(5);
    await timeSolve(12_000);

    await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Save and leave' }));

    expect(await dialog.findByText(/This solve is not saved yet/)).toBeVisible();
    expect(screen.queryByText('Another page')).not.toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Save and leave' }));

    expect(await screen.findByText('Another page')).toBeVisible();
    expect(sent).toHaveLength(2);
  });

  it('keeps a solve with its cube when another tab has gone on', async () => {
    const { state, sent } = stubCompetition();
    const user = userEvent.setup();
    renderTimer();
    await screen.findByRole('timer');
    await untilCube(1);
    await timeSolve(12_000);

    state.solves = solvesOf(13);
    returnToTab();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(scramble()).toBe(SCRAMBLES[0]);
    await user.click(screen.getByRole('button', { name: 'Save 12.00 s' }));
    await waitFor(() => expect(sent).toEqual([expect.objectContaining({ number: 1 })]));
  });

  it('has nothing to do after the last solve', async () => {
    stubCompetition({ solves: solvesOf(12, 13, 14, 15, 16) });
    renderTimer();

    expect(await screen.findByText('All results')).toBeVisible();
  });
});
