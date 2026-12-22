import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearAccessToken, REQUEST_TIMEOUT_MS } from '@/services/api';
import { setCsrfCookie } from '@/test/cookies';

import { useAuthStore } from '../model/authStore';
import { jsonResponse, setAuthState, tokenResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { ResetPasswordPage } from './ResetPasswordPage';

const routes = [
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/forgot-password', element: <p>Forgot password</p> },
];

describe('ResetPasswordPage', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const originalInitialize = useAuthStore.getState().initialize;
  const initialize = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  beforeEach(() => {
    setAuthState('anonymous');
    useAuthStore.setState({ initialize });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    useAuthStore.setState({ initialize: originalInitialize });
    initialize.mockClear();
    vi.useRealTimers();
    clearAccessToken();
    setCsrfCookie(null);
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  async function fillAndSubmit(password: string, confirmation = password) {
    const user = userEvent.setup();
    if (password) await user.type(screen.getByLabelText('New password'), password);
    if (confirmation) await user.type(screen.getByLabelText('Confirm new password'), confirmation);
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    return user;
  }

  it('checks the passwords before calling the API', async () => {
    renderRoutes(routes, '/reset-password?token=abc');

    await fillAndSubmit('short', 'other');
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sets the password, confirms it and drops the token from the address', async () => {
    fetchMock.mockResolvedValue(jsonResponse(204));
    const router = renderRoutes(routes, '/reset-password?token=abc');

    await fillAndSubmit('correct-horse');

    expect(await screen.findByText('Your account access has been recovered.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/password/reset');
    expect(init?.body).toBe('{"token":"abc","new_password":"correct-horse"}');
    expect(router.state.location.search).toBe('');
    expect(initialize).not.toHaveBeenCalled();
  });

  it('checks the current session again, as the reset may have ended it', async () => {
    setAuthState('authenticated');
    fetchMock.mockResolvedValue(jsonResponse(204));
    renderRoutes(routes, '/reset-password?token=abc');

    await fillAndSubmit('correct-horse');

    expect(await screen.findByText('Your account access has been recovered.')).toBeInTheDocument();
    expect(initialize).toHaveBeenCalledTimes(1);
  });

  it('checks the session but does not pull back a user who left', async () => {
    setAuthState('authenticated');
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const router = renderRoutes(routes, '/reset-password?token=abc');

    await fillAndSubmit('correct-horse');
    await act(() => router.navigate('/forgot-password'));
    await act(async () => {
      answer(jsonResponse(204));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(router.state.location.pathname).toBe('/forgot-password');
    expect(initialize).toHaveBeenCalledTimes(1);
  });

  it('finishes when the server confirms after the wait', async () => {
    vi.useFakeTimers();
    setAuthState('authenticated');
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const router = renderRoutes(routes, '/reset-password?token=abc');

    for (const label of ['New password', 'Confirm new password']) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: 'correct-horse' } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    await act(() => vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS));
    expect(screen.getByRole('alert')).toHaveTextContent('Your new password may already be saved.');
    expect(initialize).not.toHaveBeenCalled();

    await act(async () => {
      answer(jsonResponse(204));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText('Your account access has been recovered.')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    expect(initialize).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ends the session here if the reset ended it', 401, 'anonymous'],
    ["keeps another account's session", 200, 'authenticated'],
  ])('when the answer is lost, %s', async (_name, status, expected) => {
    setAuthState('authenticated');
    setCsrfCookie('csrf-1');
    fetchMock.mockImplementation(async (url) => {
      if (!String(url).endsWith('/auth/refresh')) throw new TypeError('Failed to fetch');
      return status === 200 ? tokenResponse() : jsonResponse(status);
    });
    renderRoutes(routes, '/reset-password?token=abc');

    await fillAndSubmit('correct-horse');

    expect(await screen.findByRole('alert')).toHaveTextContent('may already be saved');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(useAuthStore.getState().status).toBe(expected));
  });

  it('suggests the new password when a retry finds the link used', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValueOnce(jsonResponse(400));
    renderRoutes(routes, '/reset-password?token=abc');

    const user = await fillAndSubmit('correct-horse');
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    await user.click(screen.getByRole('button', { name: 'Save new password' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'the new password from your earlier attempt may be saved',
    );
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  });

  it('offers a new link when the token is rejected', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400));
    renderRoutes(routes, '/reset-password?token=old');

    const user = await fillAndSubmit('correct-horse');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This link has expired or was already used.',
    );
    await user.click(screen.getByRole('link', { name: 'Request a new link' }));

    expect(screen.getByText('Forgot password')).toBeInTheDocument();
  });

  it('asks for another password when the backend refuses it', async () => {
    fetchMock.mockResolvedValue(jsonResponse(422));
    renderRoutes(routes, '/reset-password?token=abc');

    await fillAndSubmit('password123');

    expect(await screen.findByText(/has appeared in a data breach/)).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toHaveFocus();
  });

  it('keeps the passwords for a retry after a failure', async () => {
    fetchMock.mockResolvedValue(jsonResponse(503));
    renderRoutes(routes, '/reset-password?token=abc');

    const user = await fillAndSubmit('correct-horse');
    await user.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(screen.getByLabelText('New password')).toHaveValue('correct-horse');
  });

  it('asks for the address when opened without a token', () => {
    renderRoutes(routes, '/reset-password');

    expect(screen.getByText('Forgot password')).toBeInTheDocument();
  });
});
