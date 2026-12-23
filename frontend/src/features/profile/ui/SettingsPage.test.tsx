import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { DEFAULT_TIMER_SETTINGS } from '@/features/settings';
import { ApiError } from '@/services/api';

import { SettingsPage } from './SettingsPage';

const routes = [
  {
    path: '/settings',
    element: (
      <QueryClientProvider client={new QueryClient()}>
        <SettingsPage />
      </QueryClientProvider>
    ),
  },
  { path: '/login', element: <p>Sign-in page</p> },
];

describe('SettingsPage', () => {
  const logout = vi.fn<() => Promise<void>>();
  const logoutAll = vi.fn<() => Promise<void>>();

  beforeEach(() => {
    logout.mockReset().mockImplementation(async () => setAuthState('anonymous'));
    logoutAll.mockReset().mockResolvedValue(undefined);
    setAuthState('authenticated');
    useAuthStore.setState({ logout, logoutAll });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(200, DEFAULT_TIMER_SETTINGS)),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  async function openConfirmation() {
    await userEvent.click(screen.getByRole('button', { name: 'Sign out on all devices' }));
    return within(screen.getByRole('dialog', { name: 'Sign out on all devices?' }));
  }

  it('has the timer preferences above the account', async () => {
    renderRoutes(routes, '/settings');

    await screen.findByLabelText('WCA Inspection');

    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toEqual([
      'Timer preferences',
      'Privacy and account',
    ]);
  });

  it('links to the account and signs out on this device', async () => {
    renderRoutes(routes, '/settings');
    expect(screen.getByRole('link', { name: 'Account details' })).toHaveAttribute(
      'href',
      '/account',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(logoutAll).not.toHaveBeenCalled();
  });

  it('stays put when a newer session began before the sign-out finished', async () => {
    logout.mockResolvedValue(undefined);
    const router = renderRoutes(routes, '/settings');

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(router.state.location.pathname).toBe('/settings');
  });

  it('signs out on all devices only after confirming', async () => {
    renderRoutes(routes, '/settings');

    const first = await openConfirmation();
    await userEvent.click(first.getByRole('button', { name: 'Cancel' }));
    expect(logoutAll).not.toHaveBeenCalled();

    const second = await openConfirmation();
    await userEvent.click(second.getByRole('button', { name: 'Sign out on all devices' }));

    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(logoutAll).toHaveBeenCalledTimes(1);
  });

  it('stays signed in and offers another try when the request fails', async () => {
    logoutAll.mockRejectedValue(new ApiError(503, 'UNAVAILABLE', 'Unavailable.'));
    renderRoutes(routes, '/settings');

    const dialog = await openConfirmation();
    await userEvent.click(dialog.getByRole('button', { name: 'Sign out on all devices' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent('You could not be signed out.');
    expect(dialog.getByRole('button', { name: 'Sign out on all devices' })).toBeEnabled();
  });

  it('calls the result unconfirmed when the server does not answer', async () => {
    logoutAll.mockRejectedValue(new ApiError(0, 'TIMEOUT', 'No answer.'));
    renderRoutes(routes, '/settings');

    const dialog = await openConfirmation();
    await userEvent.click(dialog.getByRole('button', { name: 'Sign out on all devices' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'The server did not confirm the sign-out.',
    );
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});
