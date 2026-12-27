import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { DEFAULT_TIMER_SETTINGS } from '@/features/settings';
import { useLastSettings } from '@/features/settings/model/lastSettings';
import { Toaster } from '@/shared/ui';

import { useOfflineTimer } from '../model/offlineTimer';
import { type UnsavedSolve, useUnsavedSolves } from '../model/unsavedSolves';
import {
  createTestClient,
  renderTimer,
  resetSolvingStores,
  session,
  stubSolvingApi,
  timeSolve,
} from '../test/fixtures';
import { OfflineTimer } from './OfflineTimer';

// jsdom has no web workers, so the scrambles are made up here.
const { generateScramble } = vi.hoisted(() => ({ generateScramble: vi.fn() }));
vi.mock('../lib/generateScramble', () => ({ generateScramble }));

const waiting = () => useUnsavedSolves.getState().solves;
const button = (name: string) => screen.getByRole('button', { name });

describe('OfflineTimer', () => {
  beforeEach(() => {
    resetSolvingStores();
    generateScramble.mockReset().mockResolvedValue("R U R'");
    useLastSettings.setState({ userId: null, settings: null });
    useOfflineTimer.setState({
      userId: testUser.id,
      session: { id: 'big', name: 'Big', puzzle: 'CUBE_4' },
    });
    setAuthState('error');
  });

  afterEach(() => vi.unstubAllGlobals());

  // Without a router, because the app has none before there is a session.
  function renderOffline(onConnect = vi.fn(() => Promise.resolve(true))) {
    render(
      <QueryClientProvider client={createTestClient()}>
        <OfflineTimer userId={testUser.id} onConnect={onConnect} />
        <Toaster />
      </QueryClientProvider>,
    );
    return onConnect;
  }

  it('keeps the solves for the session that the user had last', async () => {
    renderOffline();
    expect(screen.getByRole('heading', { name: 'Big' })).toBeInTheDocument();
    expect(generateScramble).toHaveBeenCalledWith('CUBE_4');

    await timeSolve(61_000);

    expect(screen.getByText('It waits here until you are connected.')).toBeInTheDocument();
    expect(waiting()).toMatchObject([
      { user_id: testUser.id, session_id: 'big', puzzle: 'CUBE_4', duration_ms: 61_000 },
    ]);

    await userEvent.click(button('+2'));
    expect(waiting()).toMatchObject([{ penalty: 'PLUS_TWO' }]);

    await userEvent.click(button('Delete'));
    expect(waiting()).toEqual([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(waiting()).toMatchObject([{ user_id: testUser.id, penalty: 'PLUS_TWO' }]);
  });

  it('shows only the solves of this session and this user', async () => {
    const solve = (id: string, changes: Partial<UnsavedSolve> = {}): UnsavedSolve => ({
      id,
      user_id: testUser.id,
      session_id: 'big',
      puzzle: 'CUBE_4',
      duration_ms: 60_000,
      penalty: 'NONE',
      scramble: null,
      solved_at: '2026-12-27T12:00:00Z',
      ...changes,
    });
    useUnsavedSolves.setState({
      solves: [
        solve('a'),
        solve('b', { user_id: 'someone-else' }),
        solve('c', { session_id: 'session-1' }),
      ],
    });
    renderOffline();

    expect(await screen.findByText('1 solve')).toBeInTheDocument();
  });

  it('keeps only the solves that the user chooses when they want that', async () => {
    useLastSettings.setState({
      userId: testUser.id,
      settings: { ...DEFAULT_TIMER_SETTINGS, auto_save_solves: false },
    });
    renderOffline();
    await timeSolve(50_000);
    expect(waiting()).toEqual([]);

    await userEvent.click(button('Save solve'));

    expect(waiting()).toMatchObject([{ duration_ms: 50_000 }]);
  });

  it('keeps the last solve before it connects, because the timer closes then', async () => {
    useLastSettings.setState({
      userId: testUser.id,
      settings: { ...DEFAULT_TIMER_SETTINGS, auto_save_solves: false },
    });
    const connect = renderOffline(
      vi.fn(() => {
        expect(waiting()).toMatchObject([{ duration_ms: 50_000 }]);
        return Promise.resolve(false);
      }),
    );
    await timeSolve(50_000);

    await userEvent.click(button('Connect'));

    expect(connect).toHaveBeenCalledOnce();
    expect(waiting()).toHaveLength(1);
  });

  it('says so when there is still no connection', async () => {
    const connect = renderOffline();

    await userEvent.click(button('Connect'));

    expect(connect).toHaveBeenCalledOnce();
    expect(await screen.findAllByText('The server still cannot be reached')).not.toHaveLength(0);
    expect(button('Connect')).toBeEnabled();
  });

  it('offers to save once the connection is back, instead of stopping a solve', async () => {
    const connect = renderOffline();
    act(() => void window.dispatchEvent(new Event('online')));
    expect(connect).not.toHaveBeenCalled();

    await userEvent.click(await screen.findByRole('button', { name: 'Save your solves' }));

    expect(connect).toHaveBeenCalledOnce();
  });
});

describe('what the timer remembers for a time without a connection', () => {
  beforeEach(() => {
    resetSolvingStores();
    generateScramble.mockReset().mockResolvedValue("R U R'");
    setAuthState('anonymous');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('is who was signed in and their session, until they sign out', async () => {
    act(() => setAuthState('authenticated'));
    expect(useOfflineTimer.getState()).toEqual({ userId: testUser.id, session: null });

    stubSolvingApi([session('big', 'Big', 'CUBE_4')]);
    renderTimer();
    await waitFor(() =>
      expect(useOfflineTimer.getState().session).toEqual({
        id: 'big',
        name: 'Big',
        puzzle: 'CUBE_4',
      }),
    );
    expect(within(screen.getByRole('complementary')).getByText('Big')).toBeInTheDocument();

    act(() => setAuthState('anonymous'));
    expect(useOfflineTimer.getState()).toEqual({ userId: null, session: null });
  });
});
