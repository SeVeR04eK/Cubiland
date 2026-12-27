import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { recentSolvesQuery } from '../api/queries';
import { createTestClient, resetSolvingStores, session, stubSolvingApi } from '../test/fixtures';
import {
  addUnsavedSolve,
  changeUnsavedSolve,
  dropUnsavedSolves,
  saveUnsavedSolves,
  UNSAVED_SOLVES_KEY,
  type UnsavedSolve,
  useUnsavedSolves,
} from './unsavedSolves';

const unsaved = (id: string, changes: Partial<UnsavedSolve> = {}): UnsavedSolve => ({
  id,
  user_id: testUser.id,
  session_id: 'session-1',
  duration_ms: 10_000,
  penalty: 'NONE',
  scramble: 'R U',
  solved_at: '2026-12-22T10:00:00Z',
  ...changes,
});

const waiting = () => useUnsavedSolves.getState().solves.map(({ id }) => id);
const stored = () =>
  (JSON.parse(localStorage.getItem(UNSAVED_SOLVES_KEY) ?? '[]') as UnsavedSolve[]).map(
    ({ id }) => id,
  );
const save = () => saveUnsavedSolves(createTestClient(), testUser.id);

describe('unsaved solves', () => {
  beforeEach(() => {
    resetSolvingStores();
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps a solve in the browser until the API confirms it', async () => {
    const api = stubSolvingApi();
    api.failures['POST /solves'] = 'network-error';
    addUnsavedSolve(unsaved('a'));
    expect(stored()).toEqual(['a']);

    await save();
    expect(waiting()).toEqual(['a']);
    expect(stored()).toEqual(['a']);

    delete api.failures['POST /solves'];
    await save();
    expect(waiting()).toEqual([]);
    expect(localStorage.getItem(UNSAVED_SOLVES_KEY)).toBeNull();
    expect(api.solves).toMatchObject([{ id: 'a', duration_ms: 10_000, penalty: 'NONE' }]);
  });

  it('never sends who a solve belongs to', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('a'));

    await save();

    expect(api.requests[0]?.body).toEqual({
      id: 'a',
      session_id: 'session-1',
      duration_ms: 10_000,
      penalty: 'NONE',
      scramble: 'R U',
      solved_at: '2026-12-22T10:00:00Z',
    });
  });

  it('sends the solves one by one, oldest first, and stops while the server is down', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('a'));
    addUnsavedSolve(unsaved('b'));
    api.failures['POST /solves'] = { status: 503 };

    await save();
    expect(api.requests).toHaveLength(1);

    delete api.failures['POST /solves'];
    await save();
    expect(api.solves.map(({ id }) => id)).toEqual(['b', 'a']);
  });

  it('goes on after a solve that the API refuses', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('a'));
    api.failures['POST /solves'] = { status: 409 };

    await save();
    addUnsavedSolve(unsaved('b'));
    await save();

    expect(api.requests).toHaveLength(3);
    expect(waiting()).toEqual(['a', 'b']);
  });

  it('includes a solve that ends while others are sent', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('a'));

    const saving = save();
    addUnsavedSolve(unsaved('b'));
    // Finishing a solve asks for a save, which joins the one under way.
    expect(save()).toBe(saving);
    await saving;

    expect(waiting()).toEqual([]);
    expect(api.requests.filter(({ request }) => request === 'POST /solves')).toHaveLength(2);
  });

  it('leaves the solves of another user alone', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('theirs', { user_id: 'someone-else' }));

    await save();

    expect(api.requests).toEqual([]);
    expect(stored()).toEqual(['theirs']);
  });

  it('does not save into the account of whoever signed in since', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('a'));
    setAuthState('authenticated', { ...testUser, id: 'someone-else' });

    await save();

    expect(api.requests).toEqual([]);
    expect(waiting()).toEqual(['a']);
  });

  it('adds a penalty that was set after a save without an answer', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('a'));
    await save();
    // The server has it, but this browser never heard back.
    addUnsavedSolve(unsaved('a'));
    changeUnsavedSolve('a', { penalty: 'DNF' });

    await save();

    expect(api.solves).toMatchObject([{ id: 'a', penalty: 'DNF' }]);
    expect(waiting()).toEqual([]);
  });

  it('keeps a penalty that another tab sets while the solve is sent', async () => {
    const api = stubSolvingApi();
    addUnsavedSolve(unsaved('a'));

    const saving = save();
    changeUnsavedSolve('a', { penalty: 'DNF' });
    await saving;

    expect(api.solves).toMatchObject([{ id: 'a', penalty: 'DNF' }]);
    expect(waiting()).toEqual([]);
  });

  it('uses the newest session for a solve that ended before they were loaded', async () => {
    const api = stubSolvingApi([session('session-2', 'Evening'), session('session-1', 'First')]);
    addUnsavedSolve(unsaved('a', { session_id: null }));

    await save();

    expect(api.solves).toMatchObject([{ id: 'a', session_id: 'session-2' }]);
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it('uses the newest session when its own was deleted, and says so', async () => {
    const api = stubSolvingApi([session('session-2', 'Evening')]);
    addUnsavedSolve(unsaved('a', { session_id: 'deleted' }));

    await save();

    expect(api.solves).toMatchObject([{ id: 'a', session_id: 'session-2' }]);
    expect(useToastStore.getState().toasts).toMatchObject([
      { description: 'It was deleted, so your solve was saved in Evening.' },
    ]);
  });

  it('never puts a solve into a session for another cube', async () => {
    const api = stubSolvingApi([
      session('big', 'Big', 'CUBE_4'),
      session('session-1', 'First'),
      session('small', 'Small', 'CUBE_2'),
    ]);
    addUnsavedSolve(unsaved('a', { session_id: null }));
    addUnsavedSolve(unsaved('b', { session_id: 'deleted', puzzle: 'CUBE_2' }));

    await save();

    expect(api.solves).toMatchObject([
      { id: 'b', session_id: 'small' },
      { id: 'a', session_id: 'session-1' },
    ]);
  });

  it('creates a session when the only one for a cube was deleted', async () => {
    const api = stubSolvingApi([session('session-1', 'First')]);
    addUnsavedSolve(unsaved('a', { session_id: 'deleted', puzzle: 'CUBE_4' }));

    await save();

    expect(api.sessions[0]).toMatchObject({ name: '4×4×4', puzzle: 'CUBE_4' });
    expect(api.solves).toMatchObject([{ id: 'a', session_id: api.sessions[0]!.id }]);
  });

  it('knows which solves could not be saved', async () => {
    const api = stubSolvingApi();
    api.failures['POST /solves'] = 'network-error';
    addUnsavedSolve(unsaved('a'));
    expect(useUnsavedSolves.getState().failed).toEqual([]);

    await save();
    expect(useUnsavedSolves.getState().failed).toEqual(['a']);

    delete api.failures['POST /solves'];
    await save();
    expect(useUnsavedSolves.getState().failed).toEqual([]);
  });

  it('drops the solves of a session that the user deleted', () => {
    addUnsavedSolve(unsaved('a'));
    addUnsavedSolve(unsaved('b', { session_id: 'session-2' }));

    dropUnsavedSolves('session-1');

    expect(stored()).toEqual(['b']);
  });

  it('does not move a solve on whose session the user deletes while it is sent', async () => {
    const api = stubSolvingApi([session('session-2', 'Evening')]);
    addUnsavedSolve(unsaved('a'));

    const saving = save();
    dropUnsavedSolves('session-1');
    await saving;

    expect(api.requests.map(({ request }) => request)).toContain('POST /solves');
    expect(api.solves).toEqual([]);
  });

  it('shows a solve that another tab has saved at the same time', async () => {
    stubSolvingApi();
    const client = createTestClient();
    const recent = recentSolvesQuery('session-1');
    await client.fetchQuery(recent);
    addUnsavedSolve(unsaved('a'));

    const saving = saveUnsavedSolves(client, testUser.id);
    localStorage.removeItem(UNSAVED_SOLVES_KEY);
    window.dispatchEvent(new StorageEvent('storage', { key: UNSAVED_SOLVES_KEY }));
    await saving;

    expect(client.getQueryData(recent.queryKey)?.items).toMatchObject([{ id: 'a' }]);
  });

  it('follows the changes of another tab', () => {
    addUnsavedSolve(unsaved('a'));
    localStorage.removeItem(UNSAVED_SOLVES_KEY);

    window.dispatchEvent(new StorageEvent('storage', { key: UNSAVED_SOLVES_KEY }));

    expect(waiting()).toEqual([]);
  });

  it('keeps what another tab stored when it adds its own', () => {
    localStorage.setItem(UNSAVED_SOLVES_KEY, JSON.stringify([unsaved('other-tab')]));

    addUnsavedSolve(unsaved('a'));

    expect(stored()).toEqual(['other-tab', 'a']);
  });

  // Last, because the tab then stops using the storage for good.
  it('keeps the solves in memory when the browser refuses to store them', async () => {
    const api = stubSolvingApi();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });

    addUnsavedSolve(unsaved('a'));
    addUnsavedSolve(unsaved('b'));
    expect(waiting()).toEqual(['a', 'b']);
    // What another tab stores must not replace them.
    window.dispatchEvent(new StorageEvent('storage', { key: UNSAVED_SOLVES_KEY }));
    expect(waiting()).toEqual(['a', 'b']);

    await save();
    expect(api.solves).toHaveLength(2);
    expect(waiting()).toEqual([]);
  });
});
