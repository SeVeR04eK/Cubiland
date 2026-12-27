import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stubApi } from '@/features/learning/test/fixtures';
import { useToastStore } from '@/shared/ui/Toast/toastStore';
import { setCsrfCookie } from '@/test/cookies';

import { PENDING_LOGOUT_KEY } from '../model/authStore';
import { RequireGuest } from '../routing/RequireGuest';
import { setAuthState, testUser } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { GoogleConnectPage } from './GoogleConnectPage';
import { GoogleRegisterPage } from './GoogleRegisterPage';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';

const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth?state=abc';
const EMAIL = 'speedy@example.com';
const TOKEN = { access_token: 'access-1', token_type: 'bearer', expires_in: 900 };

const routes = [
  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/login/google', element: <GoogleConnectPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/register/google', element: <GoogleRegisterPage /> },
    ],
  },
  { path: '/', element: <p>Home</p> },
  { path: '/timer', element: <p>Timer</p> },
];

const open = (address: string) => renderRoutes(routes, address, 'google_sign_in');
const google = () => screen.getByRole('button', { name: 'Continue with Google' });

function sent(path: string): unknown {
  const call = vi.mocked(fetch).mock.calls.find(([url]) => String(url).endsWith(path));
  return call && JSON.parse(String(call[1]?.body));
}

describe('Signing in with Google', () => {
  const assign = vi.fn<(url: string) => void>();
  beforeEach(() => {
    localStorage.clear();
    setAuthState('anonymous');
    vi.stubGlobal('location', { ...window.location, assign });
    stubApi({
      '/auth/google/start': { status: 200, body: { url: GOOGLE } },
      '/auth/google/identity': { status: 200, body: { email: EMAIL } },
      '/auth/google/register': { status: 201, body: TOKEN },
      '/auth/google/connect': { status: 204 },
      '/auth/login': { status: 200, body: TOKEN },
      '/auth/logout': { status: 204 },
      '/users/me': { status: 200, body: testUser },
    });
  });
  afterEach(() => {
    setCsrfCookie(null);
    assign.mockReset();
    vi.unstubAllGlobals();
  });

  it.each(['/login', '/register'])('is not offered on %s while it is off', (address) => {
    renderRoutes(routes, address);
    expect(screen.queryByRole('button', { name: /Google/ })).not.toBeInTheDocument();
  });

  it.each(['/login?from=%2Ftimer', '/register?from=%2Ftimer'])(
    'leaves %s for Google and says which page follows',
    async (address) => {
      open(address);
      await userEvent.click(google());

      await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE));
      expect(sent('/auth/google/start')).toEqual({ purpose: 'SIGN_IN', return_to: '/timer' });
      expect(screen.getByRole('button', { name: 'Opening Google' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    },
  );

  it('does not wait for a sign-out whose session is gone from the browser', async () => {
    localStorage.setItem(PENDING_LOGOUT_KEY, '1');
    const { requests } = stubApi({
      '/auth/google/start': { status: 200, body: { url: GOOGLE } },
      '/auth/logout': { status: 403 },
    });
    open('/login');

    await userEvent.click(google());

    await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE));
    expect(requests).not.toContain('POST /auth/logout');
    expect(localStorage.getItem(PENDING_LOGOUT_KEY)).toBeNull();
  });

  it('ends an earlier session first, whose sign-out has not reached the server', async () => {
    setCsrfCookie('csrf-1');
    localStorage.setItem(PENDING_LOGOUT_KEY, '1');
    const { answers, requests } = stubApi({
      '/auth/google/start': { status: 200, body: { url: GOOGLE } },
      '/auth/logout': 'network-error',
    });
    open('/login');

    await userEvent.click(google());
    expect(await screen.findByText(/Google could not be opened/)).toBeInTheDocument();
    expect(requests).not.toContain('POST /auth/google/start');

    answers['/auth/logout'] = { status: 204 };
    await userEvent.click(google());
    await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE));
    expect(localStorage.getItem(PENDING_LOGOUT_KEY)).toBeNull();
  });

  it('says once that it failed, and leaves the password', async () => {
    const router = open('/login?from=%2Ftimer&google=failed');

    expect(screen.getByRole('alert')).toHaveTextContent('Google could not sign you in.');
    await waitFor(() => expect(router.state.location.search).toBe('?from=%2Ftimer'));
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  describe('as a new user', () => {
    it('asks only for a username', async () => {
      open('/register/google');

      const field = await screen.findByLabelText('Username');
      expect(screen.getByText(EMAIL)).toBeInTheDocument();
      await userEvent.type(field, 'a b');
      await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
      expect(field).toHaveAccessibleDescription(/Use 3 to 30 letters, digits or underscores\./);
      expect(field).toHaveFocus();

      await userEvent.clear(field);
      await userEvent.type(field, 'speedy');
      await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
      expect(await screen.findByText('Home')).toBeInTheDocument();
      expect(sent('/auth/google/register')).toEqual({ username: 'speedy' });
    });

    it.each([
      [409, 'This username is taken. Choose another.'],
      [410, 'This took too long. Go back and choose Google again.'],
      [503, 'The service is temporarily unavailable. Try again in a moment.'],
    ])('explains an answer with the status %i', async (status, message) => {
      const { answers } = stubApi({
        '/auth/google/identity': { status: 200, body: { email: EMAIL } },
      });
      answers['/auth/google/register'] = { status };
      open('/register/google');

      await userEvent.type(await screen.findByLabelText('Username'), 'speedy');
      await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.getByLabelText('Username')).toHaveValue('speedy');
    });
  });

  describe('with an account that has a password', () => {
    async function enter(password: string) {
      const field = await screen.findByLabelText('Password');
      if (password) await userEvent.type(field, password);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in and connect' }));
      return field;
    }

    it('connects both once the password was right', async () => {
      open('/login/google?from=%2Ftimer');
      await enter('a passphrase');

      expect(await screen.findByText('Timer')).toBeInTheDocument();
      expect(sent('/auth/login')).toEqual({ identifier: EMAIL, password: 'a passphrase' });
      await waitFor(() =>
        expect(useToastStore.getState().toasts).toMatchObject([{ title: 'Google is connected' }]),
      );
      expect(sent('/auth/google/connect')).toEqual({ password: 'a passphrase' });
    });

    it.each([
      ['', 'Enter your password.'],
      ['a wrong one', 'This is not the password of that account.'],
    ])('refuses the password "%s"', async (password, message) => {
      const { requests } = stubApi({
        '/auth/google/identity': { status: 200, body: { email: EMAIL } },
        '/auth/login': { status: 401 },
      });
      open('/login/google');
      const field = await enter(password);

      await waitFor(() => expect(field).toHaveAccessibleDescription(message));
      expect(requests).not.toContain('POST /auth/google/connect');
    });

    it('signs in all the same if they cannot be connected', async () => {
      stubApi({
        '/auth/google/identity': { status: 200, body: { email: EMAIL } },
        '/auth/google/connect': { status: 409 },
        '/auth/login': { status: 200, body: TOKEN },
        '/users/me': { status: 200, body: testUser },
      });
      open('/login/google');
      await enter('a passphrase');

      expect(await screen.findByText('Home')).toBeInTheDocument();
      await waitFor(() =>
        expect(useToastStore.getState().toasts).toMatchObject([
          { title: 'Google could not be connected' },
        ]),
      );
    });
  });

  it.each(['/login/google?from=%2Ftimer', '/register/google?from=%2Ftimer'])(
    'starts again on %s when Google was too long ago',
    async (address) => {
      const { answers } = stubApi({ '/auth/google/identity': { status: 410 } });
      answers['/auth/google/start'] = { status: 200, body: { url: GOOGLE } };
      open(address);

      expect(await screen.findByRole('heading', { name: 'Start again with Google' })).toHaveFocus();
      await userEvent.click(google());
      await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE));
      expect(sent('/auth/google/start')).toEqual({ purpose: 'SIGN_IN', return_to: '/timer' });
    },
  );
});
