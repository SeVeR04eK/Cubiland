import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import {
  createTestClient,
  resetSolvingStores,
  storedSolve,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';
import { solvesTodayQuery, timesQuery, goalsQuery } from '@/features/solving';
import { useQuery } from '@tanstack/react-query';

import { Goals } from './Goals';

/** The section with the data that the overview gives to it. */
function Loaded() {
  const goals = useQuery(goalsQuery()).data;
  const times = useQuery(timesQuery('CUBE_3')).data;
  const solvesToday = useQuery(solvesTodayQuery()).data;
  return goals && times && <Goals goals={goals} times={times} solvesToday={solvesToday} />;
}

const NOW = new Date(2026, 11, 26, 12);

function renderGoals(goals: Record<string, number> = {}) {
  const api = stubSolvingApi();
  // Six solves of today, the fastest one with 19 seconds.
  api.solves = [21_000, 20_000, 19_000, 22_000, 20_500, 21_500].map((duration_ms, index) =>
    storedSolve(`solve-${index}`, 'session-1', { duration_ms, solved_at: NOW.toISOString() }),
  );
  api.goals = new Map(Object.entries(goals));
  render(
    <QueryClientProvider client={createTestClient()}>
      <Loaded />
    </QueryClientProvider>,
  );
  return api;
}

const rows = async () => {
  const list = within(await screen.findByRole('list'));
  return list.getAllByRole('listitem').map((row) => row.textContent);
};
const field = (name: string) => screen.getByRole('textbox', { name });
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save goals' }));
const changes = (api: ReturnType<typeof stubSolvingApi>) =>
  api.requests.filter(({ request }) => /^(PUT|DELETE)/.test(request));

describe('Goals', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    resetSolvingStores();
    setAuthState('authenticated');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows how far each goal is', async () => {
    renderGoals({ SINGLE: 18_000, AO5: 30_000, AO12: 20_000, SOLVES_A_DAY: 10 });

    await waitFor(async () =>
      expect(await rows()).toEqual([
        'Single under 18.001.00 to go',
        'Average of 5 under 30.00Reached',
        'Average of 12 under 20.00No time yet',
        '10 solves a day4 to go',
      ]),
    );
  });

  it('never has nothing to go before it is reached', async () => {
    renderGoals({ SINGLE: 18_999 });

    await waitFor(async () => expect(await rows()).toEqual(['Single under 18.9990.01 to go']));
  });

  it('is reached with the solves of the day', async () => {
    renderGoals({ SOLVES_A_DAY: 6 });

    await waitFor(async () => expect(await rows()).toEqual(['6 solves a dayDone today']));
  });

  it('sets the first goals', async () => {
    const api = renderGoals();
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }));
    expect(field('Single under')).toHaveFocus();
    expect(screen.getByText('Your best is 19.00.')).toBeInTheDocument();

    await userEvent.type(field('Single under'), '1500');
    expect(screen.getByText('That is 15.00.')).toBeInTheDocument();
    await userEvent.type(field('Solves a day'), '50');
    await save();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect([...api.goals]).toEqual([
      ['SINGLE', 15_000],
      ['SOLVES_A_DAY', 50],
    ]);
    expect(await rows()).toEqual(['Single under 15.004.00 to go', '50 solves a day44 to go']);
  });

  it('changes one and removes another, and sends only these', async () => {
    const api = renderGoals({ SINGLE: 18_000, AO12: 20_000, SOLVES_A_DAY: 10 });
    await userEvent.click(await screen.findByRole('button', { name: 'Change your goals' }));

    await userEvent.clear(field('Average of 12 under'));
    await userEvent.type(field('Average of 12 under'), '19.5');
    await userEvent.clear(field('Solves a day'));
    await save();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(changes(api)).toEqual([
      { request: 'PUT /progression/goals/AO12', body: { target: 19_500 } },
      { request: 'DELETE /progression/goals/SOLVES_A_DAY', body: undefined },
    ]);
  });

  it.each([
    ['Single under', 'fast', 'Type a time, such as 19.99.'],
    ['Single under', '25', 'You have been faster already: 19.00.'],
    ['Solves a day', '1001', 'Type a number up to 1,000.'],
    ['Solves a day', '0', 'Type a number up to 1,000.'],
  ])('does not take "%s %s"', async (name, text, message) => {
    const api = renderGoals();
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }));

    await userEvent.type(field(name), text);
    await save();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(field(name)).toHaveFocus();
    expect(changes(api)).toEqual([]);
  });

  it('keeps what was typed when it could not be saved', async () => {
    const api = renderGoals();
    api.failures['PUT /progression/goals/SINGLE'] = { status: 503 };
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }));
    await userEvent.type(field('Single under'), '15');
    await save();

    expect(
      await screen.findByText('Your goals could not be saved. Try again.'),
    ).toBeInTheDocument();
    expect(field('Single under')).toHaveValue('15');

    api.failures = {};
    await save();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.goals.get('SINGLE')).toBe(15_000);
  });

  it('forgets what was typed after "Cancel"', async () => {
    renderGoals();
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }));
    await userEvent.type(field('Single under'), '15');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole('button', { name: 'Set a goal' }));

    expect(field('Single under')).toHaveValue('');
  });
});
