import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { setAuthState, testUser } from '@/features/identity/test/fixtures';

import { SessionGate } from './SessionGate';

describe('SessionGate', () => {
  let initialize: ReturnType<typeof vi.fn<() => Promise<void>>>;
  const queryClient = new QueryClient();

  beforeEach(() => {
    setAuthState('unknown');
    initialize = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    useAuthStore.setState({ initialize });
  });

  afterEach(() => {
    queryClient.clear();
  });

  function renderGate() {
    render(
      <QueryClientProvider client={queryClient}>
        <SessionGate queryClient={queryClient}>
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
