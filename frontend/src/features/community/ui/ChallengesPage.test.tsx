import { QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import { ChallengesPage } from './ChallengesPage';

const ENDS_AT = '2026-12-28T00:00:00Z';
const PUBLIC = '/progression/challenges';
const OWN = '/progression/challenges/me';

const week = {
  status: 200,
  body: {
    ends_at: ENDS_AT,
    items: [
      { kind: 'SOLVES', target: 50 },
      { kind: 'CASES', target: 10 },
      { kind: 'DRILLS', target: 5 },
    ],
  },
};
const ownWeek = (completed_count = 1, isLocked = false) => ({
  status: 200,
  body: {
    ends_at: ENDS_AT,
    completed_count,
    items: [
      { kind: 'SOLVES', target: 50, current: 32, completed_at: null, is_locked: false },
      {
        kind: 'SOLVE_DAYS',
        target: 4,
        current: 6,
        completed_at: '2026-12-24T12:00:00Z',
        is_locked: false,
      },
      { kind: 'DRILLS', target: 5, current: 0, completed_at: null, is_locked: isLocked },
    ],
  },
});

function renderChallenges(answers: Parameters<typeof stubApi>[0]) {
  const api = stubApi(answers);
  renderRoutes(
    [
      {
        path: '/community/challenges',
        element: (
          <QueryClientProvider client={createTestClient()}>
            <ChallengesPage />
          </QueryClientProvider>
        ),
      },
    ],
    '/community/challenges',
  );
  return api;
}

const rowOf = async (task: string) =>
  within((await screen.findByRole('link', { name: task })).closest('li')!);

describe('ChallengesPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows how far the user has come', async () => {
    renderChallenges({ [OWN]: ownWeek() });

    expect((await rowOf('Save 50 solves')).getByText('32 of 50')).toBeInTheDocument();
    const days = await rowOf('Solve on 4 days');
    expect(days.getByText('Done on 24 December')).toBeInTheDocument();
    expect(days.queryByText('6 of 4')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Finish 5 drills' })).toHaveAttribute(
      'href',
      '/practice',
    );
    expect(screen.getByText(/You have completed 1 challenge so far/)).toBeInTheDocument();
    expect(screen.getByText(/New ones come on 28 December/)).toBeInTheDocument();
  });

  it('does not count what is not there yet', async () => {
    renderChallenges({ [OWN]: ownWeek(0) });

    await rowOf('Save 50 solves');
    expect(screen.queryByText(/You have completed/)).not.toBeInTheDocument();
  });

  it('shows visitors the challenges, and how to take part', async () => {
    setAuthState('anonymous');
    const { requests } = renderChallenges({ [PUBLIC]: week });

    const row = await rowOf('Time 10 different cases');
    expect(row.queryByText(/of 10/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(requests).not.toContain(`GET ${OWN}`);
    expect(screen.queryByRole('link', { name: 'Premium' })).not.toBeInTheDocument();
  });

  it('says which challenges are part of Premium', async () => {
    renderChallenges({ [OWN]: ownWeek(1, true) });

    const locked = await rowOf('Finish 5 drills');
    expect(locked.getByRole('link', { name: 'Premium' })).toHaveAttribute('href', '/premium');
    expect(locked.queryByText('0 of 5')).not.toBeInTheDocument();
    expect((await rowOf('Save 50 solves')).getByText('32 of 50')).toBeInTheDocument();
    expect(screen.getByText(/The first one is free/)).toBeInTheDocument();
  });

  it('tells visitors what is free once there is Premium', async () => {
    setAuthState('anonymous');
    renderChallenges({
      [PUBLIC]: week,
      '/features': { status: 200, body: { chat: false, premium: true } },
    });

    expect(await screen.findByRole('link', { name: 'Premium' })).toHaveAttribute(
      'href',
      '/premium',
    );
  });

  it('loads the challenges again after a failure', async () => {
    const { answers } = renderChallenges({ [OWN]: 'network-error' });
    expect(
      await screen.findByRole('heading', { name: 'The challenges did not load' }),
    ).toBeInTheDocument();

    answers[OWN] = ownWeek();
    await userEvent.click(screen.getByRole('button', { name: 'Load them again' }));

    expect(await rowOf('Save 50 solves')).toBeDefined();
  });
});
