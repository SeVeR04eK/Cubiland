import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';

import { recentSolvesQuery } from '../api/queries';
import {
  createTestClient,
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '../test/fixtures';
import { deleteSolve, restoreSolve } from './deleteSolve';
import { addUnsavedSolve, saveUnsavedSolves, useUnsavedSolves } from './unsavedSolves';

const recent = recentSolvesQuery('session-1');

/** Two saved solves, which the page has loaded. */
async function loadSolves() {
  const api = stubSolvingApi();
  api.solves = [
    storedSolve('b', 'session-1', { solved_at: '2026-12-01T12:05:00Z' }),
    storedSolve('a', 'session-1', { solved_at: '2026-12-01T12:00:00Z' }),
  ];
  const client = createTestClient();
  await client.fetchQuery(recent);
  const listed = () => client.getQueryData(recent.queryKey)?.items.map(({ id }) => id);
  return { api, client, listed };
}

const unsaved = () => ({
  ...storedSolve('new', 'session-1', { solved_at: '2026-12-01T12:10:00Z' }),
  user_id: testUser.id,
});

describe('deleteSolve', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('takes a saved solve out of the lists, and restoring puts it back', async () => {
    const { api, client, listed } = await loadSolves();
    const solve = api.solves[1]!;

    await deleteSolve(client, solve);
    expect(api.solves.map(({ id }) => id)).toEqual(['b']);
    expect(listed()).toEqual(['b']);

    await restoreSolve(client, solve);
    expect(listed()).toEqual(['b', 'a']);
  });

  it('keeps the lists as they are when the solve cannot be deleted', async () => {
    const { api, client, listed } = await loadSolves();
    api.failures['DELETE /solves/a'] = { status: 500 };

    await expect(deleteSolve(client, api.solves[1]!)).rejects.toThrow();

    expect(listed()).toEqual(['b', 'a']);
  });

  it('takes a solve that never arrived out of the waiting ones', async () => {
    const { api, client, listed } = await loadSolves();
    addUnsavedSolve(unsaved());

    await deleteSolve(client, unsaved());

    expect(useUnsavedSolves.getState().solves).toEqual([]);
    expect(listed()).toEqual(['b', 'a']);
    expect(api.solves).toHaveLength(2);
  });

  it('lets a waiting solve wait on when it cannot be deleted', async () => {
    const { api, client } = await loadSolves();
    api.failures['POST /solves'] = 'network-error';
    api.failures['DELETE /solves/new'] = 'network-error';
    addUnsavedSolve(unsaved());

    await expect(deleteSolve(client, unsaved())).rejects.toThrow();

    expect(useUnsavedSolves.getState().solves).toMatchObject([{ id: 'new' }]);
  });

  it('restores a solve from before the sessions were loaded into the newest one', async () => {
    const { api, client } = await loadSolves();
    api.sessions = [session('session-2', 'Evening'), ...api.sessions];

    await restoreSolve(client, { ...unsaved(), session_id: null });

    expect(api.solves[0]).toMatchObject({ id: 'new', session_id: 'session-2' });
  });

  it('waits for a solve that is just being saved, so that it does not stay', async () => {
    const { api, client, listed } = await loadSolves();
    addUnsavedSolve(unsaved());
    const saving = saveUnsavedSolves(client, testUser.id);

    await Promise.all([saving, deleteSolve(client, unsaved())]);

    expect(api.requests.map(({ request }) => request)).toContain('POST /solves');
    expect(api.solves.map(({ id }) => id)).toEqual(['b', 'a']);
    expect(listed()).toEqual(['b', 'a']);
  });
});
