import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';

import { addUnsavedSolve } from '../model/unsavedSolves';
import {
  holdSpace,
  renderTimer,
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '../test/fixtures';

vi.mock('../lib/generateScramble', () => ({ generateScramble: async () => "R U R'" }));

const toggle = (name: string) => screen.findByRole('button', { name });
const sheet = () => within(screen.getByRole('region', { name: 'Sessions' }));
const dialog = () => within(screen.getByRole('dialog'));
const rows = () => sheet().getAllByRole('listitem');

function stubSessions() {
  const api = stubSolvingApi([session('session-2', 'Evening'), session('session-1', 'First')]);
  api.solves = [
    storedSolve('b', 'session-1', { duration_ms: 61_140, solved_at: '2026-12-01T12:05:00Z' }),
    storedSolve('a', 'session-1', { duration_ms: 70_000, solved_at: '2026-12-01T12:00:00Z' }),
  ];
  return api;
}

/** Opens the sessions beside the timer. The older one has two solves. */
async function openSessions(entry = 'Rename or delete') {
  const api = stubSessions();
  const view = renderTimer();
  const user = userEvent.setup();
  await user.click(await toggle('Evening'));
  await user.click(screen.getByRole('button', { name: entry }));
  return { api, user, ...view };
}

describe('the sessions', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('hang from the name of the current one', async () => {
    stubSessions();
    renderTimer();
    const user = userEvent.setup();
    const current = await toggle('Evening');
    expect(current).toHaveAttribute('aria-expanded', 'false');

    await user.click(current);

    expect(current).toHaveAttribute('aria-expanded', 'true');
    const names = screen.getAllByRole('button', { name: /solves$/ });
    expect(names.map((button) => button.textContent)).toEqual([
      'Evening 0 solves',
      'First 2 solves',
    ]);
    expect(names[0]).toHaveAttribute('aria-current');

    await user.keyboard('{Escape}');
    expect(current).toHaveAttribute('aria-expanded', 'false');
    expect(current).toHaveFocus();
  });

  it('are listed newest first with their best and last solve, and the current one is marked', async () => {
    await openSessions();

    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toHaveTextContent(/^EveningIn use.*No solves yet/);
    expect(rows()[1]).toHaveTextContent(
      /^First.*2 solves, best 1:01\.14.*Last solve on 1 December/,
    );
  });

  it('can be used', async () => {
    const { user } = await openSessions();

    await user.click(sheet().getByRole('button', { name: 'Use this session, First' }));

    expect(await toggle('First')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Sessions' })).not.toBeInTheDocument();
  });

  it('close with the button', async () => {
    const { user } = await openSessions();

    await user.click(sheet().getByRole('button', { name: 'Close' }));

    const name = await toggle('Evening');
    await waitFor(() => expect(name).toHaveFocus());
  });

  it('keep the spacebar for the field and the questions', async () => {
    const { user } = await openSessions('New session');

    expect(sheet().getByLabelText('New session')).toHaveFocus();
    await user.keyboard('Big cubes');
    expect(sheet().getByLabelText('New session')).toHaveValue('Big cubes');

    await user.click(sheet().getByRole('button', { name: 'Rename First' }));
    expect(holdSpace().defaultPrevented).toBe(false);
    expect(screen.getByRole('timer')).toHaveAttribute('data-phase', 'ready');
    await user.keyboard('{Escape}');

    await user.click(sheet().getByRole('button', { name: 'Delete First' }));
    expect(dialog().getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(holdSpace().defaultPrevented).toBe(false);
    expect(screen.getByRole('timer')).toHaveAttribute('data-phase', 'ready');
  });

  it('begin with a new one, and the timer goes on in it', async () => {
    const { api, user } = await openSessions('New session');

    await user.type(sheet().getByLabelText('New session'), '  Big cubes ');
    await user.click(sheet().getByRole('button', { name: 'Create session' }));

    expect(await toggle('Big cubes')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Sessions' })).not.toBeInTheDocument();
    expect(api.sessions.map(({ name }) => name)).toEqual(['Big cubes', 'Evening', 'First']);
  });

  it('are created once, also with a second press', async () => {
    const { api, user } = await openSessions('New session');
    api.failures['POST /solve-sessions'] = 'pending';

    await user.type(sheet().getByLabelText('New session'), 'Big cubes{Enter}{Enter}');

    expect(sheet().getByRole('button', { name: 'Creating' })).toBeInTheDocument();
    expect(api.requests.filter(({ request }) => request === 'POST /solve-sessions')).toHaveLength(
      1,
    );
  });

  it('need a name', async () => {
    const { api, user } = await openSessions();

    await user.click(sheet().getByRole('button', { name: 'Create session' }));

    expect(sheet().getByText('Enter a name for the session.')).toBeInTheDocument();
    expect(sheet().getByLabelText('New session')).toHaveFocus();
    expect(api.sessions).toHaveLength(2);
  });

  it('keep the typed name when one cannot be created', async () => {
    const { api, user } = await openSessions();
    api.failures['POST /solve-sessions'] = 'network-error';

    await user.type(sheet().getByLabelText('New session'), 'Big cubes');
    await user.click(sheet().getByRole('button', { name: 'Create session' }));

    expect(await sheet().findByText(/The session could not be created/)).toBeInTheDocument();
    expect(sheet().getByLabelText('New session')).toHaveValue('Big cubes');
  });

  it('can be renamed', async () => {
    const { user } = await openSessions();

    await user.click(sheet().getByRole('button', { name: 'Rename First' }));
    const field = dialog().getByLabelText('Name');
    expect(field).toHaveValue('First');
    expect(field).toHaveFocus();
    // The old name is selected, so typing replaces it.
    await user.keyboard('Morning');
    await user.click(dialog().getByRole('button', { name: 'Save name' }));

    await waitFor(() => expect(rows()[1]).toHaveTextContent(/^Morning/));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keep the question open when one cannot be renamed', async () => {
    const { api, user } = await openSessions();
    api.failures['PATCH /solve-sessions/session-1'] = { status: 500 };

    await user.click(sheet().getByRole('button', { name: 'Rename First' }));
    await user.clear(dialog().getByLabelText('Name'));
    await user.click(dialog().getByRole('button', { name: 'Save name' }));
    expect(dialog().getByText('Enter a name for the session.')).toBeInTheDocument();

    await user.type(dialog().getByLabelText('Name'), 'Morning{Enter}');

    expect(await dialog().findByText(/The name could not be changed/)).toBeInTheDocument();
    expect(dialog().getByLabelText('Name')).toHaveValue('Morning');
  });

  it('say what is lost before one is deleted', async () => {
    const { api, user } = await openSessions();
    await user.click(sheet().getByRole('button', { name: 'Use this session, First' }));
    await user.click(await toggle('First'));
    await user.click(screen.getByRole('button', { name: 'Rename or delete' }));

    await user.click(sheet().getByRole('button', { name: 'Delete First' }));
    expect(dialog().getByRole('heading', { name: 'Delete First?' })).toBeInTheDocument();
    expect(
      dialog().getByText('Its 2 solves are deleted too. This cannot be undone.'),
    ).toBeInTheDocument();
    // Enter must not delete anything by accident.
    expect(dialog().getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(api.sessions).toHaveLength(2);

    await user.click(sheet().getByRole('button', { name: 'Delete First' }));
    await user.click(dialog().getByRole('button', { name: 'Delete session' }));

    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(api.solves).toEqual([]);
    // The timer goes on in the session that is left.
    expect(rows()[0]).toHaveTextContent(/^EveningIn use/);
  });

  it('count a solve that is not saved yet among those that are lost', async () => {
    const { api, user } = await openSessions();
    api.failures['POST /solves'] = 'network-error';
    act(() => addUnsavedSolve({ ...storedSolve('new', 'session-1'), user_id: testUser.id }));

    await user.click(sheet().getByRole('button', { name: 'Delete First' }));

    expect(dialog().getByText(/^Its 3 solves are deleted too/)).toBeInTheDocument();
  });

  it('start over with a first one when the last one is deleted', async () => {
    const api = stubSolvingApi();
    renderTimer();
    const user = userEvent.setup();
    await user.click(await toggle('Session 1'));
    await user.click(screen.getByRole('button', { name: 'Rename or delete' }));
    await user.click(sheet().getByRole('button', { name: 'Delete Session 1' }));
    expect(dialog().getByText(/^It has no solves/)).toBeInTheDocument();
    await user.click(dialog().getByRole('button', { name: 'Delete session' }));

    // The API creates a session when it lists none.
    await waitFor(() => expect(api.sessions.map(({ id }) => id)).toEqual(['session-new']));
    await waitFor(() => expect(rows()[0]).toHaveTextContent(/^Session 1In use/));
  });

  it('keep the question open when one cannot be deleted', async () => {
    const { api, user } = await openSessions();
    api.failures['DELETE /solve-sessions/session-1'] = { status: 500 };

    await user.click(sheet().getByRole('button', { name: 'Delete First' }));
    await user.click(dialog().getByRole('button', { name: 'Delete session' }));

    expect(await dialog().findByText(/The session could not be deleted/)).toBeInTheDocument();
    expect(rows()).toHaveLength(2);
  });

  it('leave a new account to its own', async () => {
    await openSessions();

    act(() => setAuthState('anonymous'));

    expect(await screen.findByText('These times are not saved')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Sessions' })).not.toBeInTheDocument();
  });

  it('rise over the timer on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    stubSessions();
    renderTimer();
    const user = userEvent.setup();

    await user.click(await toggle('Evening'));

    expect(dialog().getByRole('heading', { name: 'Sessions' })).toBeInTheDocument();
    expect(dialog().getAllByRole('listitem')[1]).toHaveTextContent(
      /2 solves, best 1:01\.14, last 1 December/,
    );
    await user.click(dialog().getByRole('button', { name: 'Use this session, First' }));
    expect(await toggle('First')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
