import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/api';
import { dailyScramble } from '@/shared/lib/dailyScramble';

import type { CurrentUser, LoginCredentials } from '../api/types';
import { useAuthStore } from '../model/authStore';
import { setAuthState, testUser } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { LoginPage } from './LoginPage';

const routes = [
  { path: '/login', element: <LoginPage /> },
  { path: '/', element: <p>Home</p> },
  { path: '/progress', element: <p>Progress</p> },
  { path: '/register', element: <p>Registration</p> },
];

type Login = (credentials: LoginCredentials) => Promise<CurrentUser>;

describe('LoginPage', () => {
  let login: ReturnType<typeof vi.fn<Login>>;

  beforeEach(() => {
    setAuthState('anonymous');
    login = vi.fn<Login>().mockResolvedValue(testUser);
    useAuthStore.setState({ login });
  });

  async function fillAndSubmit(identifier: string, password: string) {
    const user = userEvent.setup();
    if (identifier) await user.type(screen.getByLabelText('Email or username'), identifier);
    if (password) await user.type(screen.getByLabelText('Password'), password);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    return user;
  }

  it('shows the form with its links', () => {
    renderRoutes(routes, '/login');

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    for (const [name, href] of [
      ['Forgot password?', '/forgot-password'],
      ['Create an account', '/register'],
      ['Open the timer', '/timer'],
    ] as const) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it("opens the timer with today's scramble", async () => {
    const router = renderRoutes([...routes, { path: '/timer', element: <p>Timer</p> }], '/login');
    const { moves } = dailyScramble();

    expect(screen.getByRole('region', { name: 'Today’s scramble' })).toHaveTextContent(moves);
    await userEvent.click(screen.getByRole('link', { name: 'Time it now' }));

    expect(screen.getByText('Timer')).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ scramble: moves });
  });

  it('asks for missing fields without calling the API', async () => {
    renderRoutes(routes, '/login');

    await fillAndSubmit('', '');

    expect(screen.getByText('Enter your email or username.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email or username')).toHaveFocus();
    expect(login).not.toHaveBeenCalled();
  });

  it('signs in and goes to the home page', async () => {
    renderRoutes(routes, '/login');

    await fillAndSubmit('  speedy ', 'correct-horse');

    expect(login).toHaveBeenCalledWith({ identifier: 'speedy', password: 'correct-horse' });
    expect(await screen.findByText('Home')).toBeInTheDocument();
  });

  it('returns to the page the user came from', async () => {
    renderRoutes(routes, { pathname: '/login', state: { from: '/progress' } });

    await fillAndSubmit('speedy', 'correct-horse');

    expect(await screen.findByText('Progress')).toBeInTheDocument();
  });

  it('takes the way back along to the registration', async () => {
    const router = renderRoutes(routes, { pathname: '/login', state: { from: '/progress' } });
    await userEvent.click(screen.getByRole('link', { name: 'Create an account' }));

    expect(router.state.location).toMatchObject({
      pathname: '/register',
      state: { from: '/progress' },
    });
  });

  it('ignores a return path outside the app', async () => {
    renderRoutes(routes, { pathname: '/login', state: { from: '//evil.example' } });

    await fillAndSubmit('speedy', 'correct-horse');

    expect(await screen.findByText('Home')).toBeInTheDocument();
  });

  it('says that it is signing in, and sends the form only once', async () => {
    login.mockReturnValue(new Promise(() => {}));
    renderRoutes(routes, '/login');

    const user = await fillAndSubmit('speedy', 'correct-horse');
    await user.type(screen.getByLabelText('Password'), '{Enter}');

    expect(screen.getByRole('button', { name: 'Signing in' })).toBeInTheDocument();
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('says above the form why signing in failed, and keeps what was typed', async () => {
    login.mockRejectedValueOnce(new ApiError(401, 'UNAUTHORIZED', 'Authentication is missing.'));
    renderRoutes(routes, '/login');

    const user = await fillAndSubmit('speedy', 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to sign in. Check your details and try again.',
    );
    expect(screen.getByLabelText('Email or username')).toHaveValue('speedy');
    expect(screen.getByLabelText('Password')).toHaveValue('wrong-password');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Home')).toBeInTheDocument();
  });

  it.each([
    [new ApiError(429, 'TOO_MANY_REQUESTS', ''), 'Too many attempts.'],
    [new ApiError(0, 'NETWORK_ERROR', ''), 'The server could not be reached.'],
    [new ApiError(503, 'HTTP_ERROR', ''), 'The service is temporarily unavailable.'],
  ])('explains a %s failure', async (error, message) => {
    login.mockRejectedValue(error);
    renderRoutes(routes, '/login');

    await fillAndSubmit('speedy', 'pw-123456');

    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
  });

  it('offers a new link to confirm the email only after a rejected sign-in', async () => {
    login.mockRejectedValueOnce(new ApiError(503, 'UNAVAILABLE', 'Unavailable.'));
    login.mockRejectedValueOnce(new ApiError(401, 'UNAUTHORIZED', 'Authentication is missing.'));
    const router = renderRoutes(
      [...routes, { path: '/resend-verification', element: <p>New link</p> }],
      '/login',
    );

    const user = await fillAndSubmit('cuber@example.com', 'wrong-password');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Get a new link' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await user.click(await screen.findByRole('link', { name: 'Get a new link' }));

    expect(router.state.location.state).toEqual({ email: 'cuber@example.com' });
  });

  it.each([
    ['logout', 'You are signed out.'],
    ['logout-pending', 'Cubiland finishes this the next time it connects.'],
    ['expired', 'Sign in again to go on where you were.'],
    ['other-tab', 'You signed out in another tab.'],
  ] as const)('explains a %s sign-out', (reason, message) => {
    useAuthStore.setState({ signOutReason: reason });
    renderRoutes(routes, '/login');

    expect(screen.getByRole('status')).toHaveTextContent(message);
  });
});
