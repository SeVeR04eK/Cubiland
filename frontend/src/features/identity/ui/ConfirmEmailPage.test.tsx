import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { accountQuery } from '../api/accountQuery';
import { jsonResponse, setAuthState } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { ConfirmEmailPage } from './ConfirmEmailPage';

const ACCOUNT = {
  email: 'old@example.com',
  password_changed_at: null,
  has_password: true,
  google_email: null,
  pending_email: null,
  is_admin: false,
};

let client: QueryClient;

const render = (entry: Parameters<typeof renderRoutes>[1]) =>
  renderRoutes(
    [
      {
        path: '/confirm-email',
        element: (
          <StrictMode>
            <QueryClientProvider client={client}>
              <ConfirmEmailPage />
            </QueryClientProvider>
          </StrictMode>
        ),
      },
      { path: '/account/email', element: <p>Change email</p> },
      { path: '/', element: <p>Home</p> },
    ],
    entry,
  );

describe('ConfirmEmailPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    client = new QueryClient();
    setAuthState('anonymous');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('confirms the new address once and drops the token from the address', async () => {
    client.setQueryData(accountQuery().queryKey, ACCOUNT);
    fetchMock.mockResolvedValue(jsonResponse(204));
    const router = render('/confirm-email?token=abc');

    expect(screen.getByRole('heading', { name: 'Confirming your new email' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your new email is in use' }),
    ).toHaveFocus();

    // StrictMode runs the effect twice, but the token works only once.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/email/confirm');
    expect(init?.body).toBe('{"token":"abc"}');
    expect(router.state.location.search).toBe('');
    expect(client.getQueryState(accountQuery().queryKey)?.isInvalidated).toBe(true);

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('leads someone who is signed in to the account', () => {
    setAuthState('authenticated');
    render({ pathname: '/confirm-email', state: { confirmed: true } });

    expect(screen.getByRole('link', { name: 'Go to your account' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it.each([
    [400, 'This link no longer works', 'Go to your account', '/account'],
    [409, 'Another account uses this email', 'Choose another email', '/account/email'],
  ])('says why an answer of %i keeps the old address', async (status, title, link, href) => {
    fetchMock.mockResolvedValue(jsonResponse(status));
    render('/confirm-email?token=abc');

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: link })).toHaveAttribute('href', href);
  });

  it('retries the same link after a failure that did not judge it', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValueOnce(jsonResponse(204));
    render('/confirm-email?token=abc');

    expect(await screen.findByText(/The server could not be reached\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'Your new email is in use' }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not pull the user back when they left before the answer', async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const router = render('/confirm-email?token=abc');

    await act(() => router.navigate('/'));
    await act(async () => {
      answer(jsonResponse(204));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('asks for the address when opened without a token', async () => {
    render('/confirm-email');

    expect(await screen.findByText('Change email')).toBeInTheDocument();
  });
});
