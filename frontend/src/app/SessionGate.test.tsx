import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { jsonResponse, setAuthState, testUser } from '@/features/identity/test/fixtures';
import { useOfflineTimer, useUnsavedSolves } from '@/features/solving';
import { addUnsavedSolve } from '@/features/solving/model/unsavedSolves';

import { SessionGate } from './SessionGate';

vi.mock('@/features/solving/lib/generateScramble', () => ({
  generateScramble: () => Promise.resolve("R U R'"),
}));

describe('SessionGate', () => {
  let initialize: ReturnType<typeof vi.fn<() => Promise<void>>>;
  const queryClient = new QueryClient();
  const openTimer = vi.fn();

  beforeEach(() => {
    setAuthState('unknown');
    initialize = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    useAuthStore.setState({ initialize });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    openTimer.mockClear();
    useOfflineTimer.setState({ userId: null, session: null });
    queryClient.clear();
  });

  function renderGate() {
    render(
      <QueryClientProvider client={queryClient}>
        <SessionGate queryClient={queryClient} openTimer={openTimer}>
          <p>App content</p>
        </SessionGate>
      </QueryClientProvider>,
    );
  }

  it('shows a loading page while the session is restored', () => {
    renderGate();

    expect(initialize).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session');
    expect(screen.queryByText('App content')).not.toBeInTheDocument();
  });

  it.each(['authenticated', 'anonymous'] as const)('renders the app once %s', (status) => {
    renderGate();

    act(() => setAuthState(status));

    expect(screen.getByText('App content')).toBeInTheDocument();
  });

  it('offers a retry when the session could not be checked', async () => {
    renderGate();
    act(() => setAuthState('error'));

    expect(screen.getByRole('heading', { name: 'The page got stuck' })).toBeInTheDocument();
    expect(screen.getByText(/The server could not be reached/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Load it again' }));

    expect(initialize).toHaveBeenCalledTimes(2);
  });

  it('tries again by itself once the connection is back', () => {
    renderGate();
    act(() => setAuthState('error'));

    act(() => void window.dispatchEvent(new Event('online')));

    expect(initialize).toHaveBeenCalledTimes(2);
  });

  it('offers the timer to whoever was signed in here before', async () => {
    renderGate();
    act(() => setAuthState('error'));
    expect(screen.queryByRole('button', { name: 'Use the timer' })).not.toBeInTheDocument();

    act(() => useOfflineTimer.setState({ userId: testUser.id }));
    await userEvent.click(screen.getByRole('button', { name: 'Use the timer' }));

    expect(screen.getByRole('region', { name: 'Solve timer' })).toBeInTheDocument();
    expect(openTimer).toHaveBeenCalledOnce();
    // A connection must not take the page away in the middle of a solve.
    act(() => void window.dispatchEvent(new Event('online')));
    expect(initialize).toHaveBeenCalledOnce();

    initialize.mockImplementation(async () => setAuthState('authenticated'));
    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

    expect(screen.getByText('App content')).toBeInTheDocument();
  });

  it('sends the solves that waited in the browser as soon as their user is there', async () => {
    const request = vi.fn<typeof fetch>(async (_url, init) =>
      jsonResponse(201, JSON.parse(String(init?.body ?? '{}'))),
    );
    vi.stubGlobal('fetch', request);
    addUnsavedSolve({
      id: 'a',
      user_id: testUser.id,
      session_id: 'session-1',
      duration_ms: 12_000,
      penalty: 'NONE',
      scramble: null,
      solved_at: '2026-12-27T12:00:00Z',
    });
    renderGate();

    act(() => setAuthState('authenticated'));

    await waitFor(() => expect(useUnsavedSolves.getState().solves).toEqual([]));
    expect(request).toHaveBeenCalledWith(
      expect.stringContaining('/solves'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('does not blame the connection when the server refused to answer', () => {
    renderGate();
    act(() => {
      setAuthState('error');
      useAuthStore.setState({ problem: 'busy' });
    });

    expect(screen.getByText(/too many requests/)).toBeInTheDocument();
    expect(screen.queryByText(/connection/)).not.toBeInTheDocument();
  });

  it('clears cached server data when the user is signed out', () => {
    queryClient.setQueryData(['private'], { secret: true });
    renderGate();
    act(() => setAuthState('authenticated'));

    act(() => setAuthState('anonymous'));

    expect(queryClient.getQueryData(['private'])).toBeUndefined();
  });

  it('clears cached server data when another user takes over, but not when the profile changes', () => {
    renderGate();
    act(() => setAuthState('authenticated'));
    queryClient.setQueryData(['private'], { secret: true });

    act(() => setAuthState('authenticated', { ...testUser, bio: 'New' }));
    expect(queryClient.getQueryData(['private'])).toEqual({ secret: true });

    act(() => setAuthState('authenticated', { ...testUser, id: 'another-account' }));
    expect(queryClient.getQueryData(['private'])).toBeUndefined();
  });
});
