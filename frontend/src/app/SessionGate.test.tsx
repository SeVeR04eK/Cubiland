import { QueryClient } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { setAuthState } from '@/features/identity/test/fixtures';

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
      <SessionGate queryClient={queryClient}>
        <p>App content</p>
      </SessionGate>,
    );
  }

  it('shows a loading page while the session is restored', () => {
    renderGate();

    expect(initialize).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…');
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

    expect(screen.getByRole('alert')).toHaveTextContent('The server could not be reached.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(initialize).toHaveBeenCalledTimes(2);
  });

  it('clears cached server data when the user is signed out', () => {
    queryClient.setQueryData(['private'], { secret: true });
    renderGate();
    act(() => setAuthState('authenticated'));

    act(() => setAuthState('anonymous'));

    expect(queryClient.getQueryData(['private'])).toBeUndefined();
  });
});
