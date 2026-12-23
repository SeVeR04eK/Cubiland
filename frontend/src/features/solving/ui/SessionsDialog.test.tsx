import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import {
  holdSpace,
  renderTimer,
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '../test/fixtures';
import styles from './Timer.module.css';

vi.mock('../lib/generateScramble', () => ({ generateScramble: async () => "R U R'" }));

const dialog = () => within(screen.getByRole('dialog'));

/** Opens the list with two sessions; the older one has two solves. */
async function openSessions() {
  const api = stubSolvingApi([session('session-2', 'Evening'), session('session-1', 'First')]);
  api.solves = [storedSolve('b', 'session-1'), storedSolve('a', 'session-1')];
  renderTimer();
  const user = userEvent.setup();
  await screen.findByText('Evening');
  await user.click(screen.getByRole('button', { name: 'Sessions' }));
  return { api, user };
}

describe('SessionsDialog', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('lists the sessions, newest first, and marks the current one', async () => {
    await openSessions();

    const rows = dialog().getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['Evening0 solves', 'First2 solves']);
    expect(dialog().getByRole('button', { name: /^Evening/ })).toHaveAttribute('aria-current');
    expect(dialog().getByRole('button', { name: /^First/ })).not.toHaveAttribute('aria-current');
  });

  it('keeps the spacebar for the dialog while it is open', async () => {
    await openSessions();

    expect(holdSpace().defaultPrevented).toBe(false);
    expect(screen.getByRole('timer')).not.toHaveClass(String(styles.alone));
  });

  it('creates a session and goes on in it', async () => {
    const { api, user } = await openSessions();

    await user.type(dialog().getByLabelText('New session'), '  Big cubes ');
    await user.click(dialog().getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('heading', { name: /^Big cubes/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.sessions.map(({ name }) => name)).toEqual(['Big cubes', 'Evening', 'First']);
  });

  it('waits for the new session before another one can be chosen', async () => {
    const { api, user } = await openSessions();
    api.failures['POST /solve-sessions'] = 'pending';

    await user.type(dialog().getByLabelText('New session'), 'Big cubes');
    await user.click(dialog().getByRole('button', { name: 'Create' }));

    expect(dialog().getByRole('button', { name: /^First/ })).toBeDisabled();
    expect(dialog().getByRole('button', { name: 'Rename First' })).toBeDisabled();
    expect(dialog().getByRole('button', { name: 'Delete First' })).toBeDisabled();
  });

  it('asks for a name before it creates a session', async () => {
    const { api, user } = await openSessions();

    await user.click(dialog().getByRole('button', { name: 'Create' }));

    expect(dialog().getByText('Enter a name for the session.')).toBeInTheDocument();
    expect(api.sessions).toHaveLength(2);
  });

  it('keeps the typed name when a session cannot be created', async () => {
    const { api, user } = await openSessions();
    api.failures['POST /solve-sessions'] = 'network-error';

    await user.type(dialog().getByLabelText('New session'), 'Big cubes');
    await user.click(dialog().getByRole('button', { name: 'Create' }));

    expect(await dialog().findByText(/The session was not created/)).toBeInTheDocument();
    expect(dialog().getByLabelText('New session')).toHaveValue('Big cubes');
  });

  it('renames a session', async () => {
    const { user } = await openSessions();

    await user.click(dialog().getByRole('button', { name: 'Rename First' }));
    const field = dialog().getByLabelText('Session name');
    expect(field).toHaveValue('First');
    await user.clear(field);
    await user.type(field, 'Morning');
    await user.click(dialog().getByRole('button', { name: 'Save name' }));

    expect(await dialog().findByRole('button', { name: /^Morning/ })).toBeInTheDocument();
  });

  it('says what is lost before it deletes a session', async () => {
    const { api, user } = await openSessions();
    await user.click(dialog().getByRole('button', { name: /^First/ }));
    await user.click(screen.getByRole('button', { name: 'Sessions' }));

    await user.click(dialog().getByRole('button', { name: 'Delete First' }));
    expect(
      dialog().getByText(/First and its 2 solves will be deleted from your history/),
    ).toBeInTheDocument();
    await user.click(dialog().getByRole('button', { name: 'Cancel' }));
    expect(api.sessions).toHaveLength(2);

    await user.click(dialog().getByRole('button', { name: 'Delete First' }));
    await user.click(dialog().getByRole('button', { name: 'Confirm delete' }));

    await waitFor(() => expect(dialog().getAllByRole('listitem')).toHaveLength(1));
    expect(api.solves).toEqual([]);
    // The timer goes on in the session that is left.
    expect(screen.getByRole('heading', { name: /^Evening/ })).toBeInTheDocument();
  });

  it('starts over with a first session when the last one is deleted', async () => {
    const api = stubSolvingApi();
    renderTimer();
    const user = userEvent.setup();
    await screen.findByText('Session 1');
    await user.click(screen.getByRole('button', { name: 'Sessions' }));
    await user.click(dialog().getByRole('button', { name: 'Delete Session 1' }));
    await user.click(dialog().getByRole('button', { name: 'Confirm delete' }));

    // The API creates a session when it lists none.
    await waitFor(() => expect(api.sessions.map(({ id }) => id)).toEqual(['session-new']));
    expect(await dialog().findByRole('button', { name: /^Session 1/ })).toBeInTheDocument();
  });

  it('stays open with a message when a session cannot be deleted', async () => {
    const { api, user } = await openSessions();
    api.failures['DELETE /solve-sessions/session-1'] = { status: 500 };

    await user.click(dialog().getByRole('button', { name: 'Delete First' }));
    await user.click(dialog().getByRole('button', { name: 'Confirm delete' }));

    expect(await dialog().findByText(/The session was not deleted/)).toBeInTheDocument();
  });

  it('can load the sessions again after a failure', async () => {
    const api = stubSolvingApi();
    api.failures['GET /solve-sessions'] = 'network-error';
    renderTimer();
    const user = userEvent.setup();
    await screen.findByText('Your solves could not be loaded.');
    await user.click(screen.getByRole('button', { name: 'Sessions' }));
    expect(dialog().getByText('Your sessions could not be loaded.')).toBeInTheDocument();

    delete api.failures['GET /solve-sessions'];
    await user.click(dialog().getByRole('button', { name: 'Retry' }));

    expect(await dialog().findByRole('button', { name: /^Session 1/ })).toBeInTheDocument();
  });
});
