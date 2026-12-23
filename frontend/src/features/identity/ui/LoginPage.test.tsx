import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/services/api';
import { toast } from '@/shared/ui';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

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

  afterEach(() => {
    act(() => useToastStore.getState().toasts.forEach((item) => toast.dismiss(item.id)));
  });

  async function fillAndSubmit(identifier: string, password: string) {
    const user = userEvent.setup();
    if (identifier) await user.type(screen.getByLabelText('Username or email'), identifier);
    if (password) await user.type(screen.getByLabelText('Password'), password);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    return user;
  }

  it('renders the page heading, the form card and its links', () => {
    renderRoutes(routes, '/login');

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText('Access your lessons, saved solves and progress.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username or email')).toHaveAttribute(
      'placeholder',
      'Enter your username or e-mail',
    );
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('link', { name: 'Recover access' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByRole('link', { name: 'Try the timer' })).toHaveAttribute('href', '/timer');
  });

  it('asks for missing fields without calling the API', async () => {
    renderRoutes(routes, '/login');

    await fillAndSubmit('', '');

    expect(screen.getByText('Enter your username or e-mail.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Username or email')).toHaveFocus();
    expect(login).not.toHaveBeenCalled();
  });

  it('signs in, confirms it and goes to the home page', async () => {
    renderRoutes(routes, '/login');

    await fillAndSubmit('  speedy ', 'correct-horse');

    expect(login).toHaveBeenCalledWith({ identifier: 'speedy', password: 'correct-horse' });
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(screen.getByText('You are signed in.')).toBeInTheDocument();
  });

  it('returns to the page the user came from', async () => {
    renderRoutes(routes, { pathname: '/login', state: { from: '/progress' } });

    await fillAndSubmit('speedy', 'correct-horse');

    expect(await screen.findByText('Progress')).toBeInTheDocument();
  });

  it('ignores a return path outside the app', async () => {
    renderRoutes(routes, { pathname: '/login', state: { from: '//evil.example' } });

    await fillAndSubmit('speedy', 'correct-horse');

    expect(await screen.findByText('Home')).toBeInTheDocument();
  });

  it('replaces the form with the loading panel while signing in', async () => {
    login.mockReturnValue(new Promise(() => {}));
    renderRoutes(routes, '/login');

    await fillAndSubmit('speedy', 'correct-horse');

    expect(screen.getByRole('heading', { level: 2, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText('Signing in…')).toBeInTheDocument();
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  });

  it('shows the error panel and returns to the form with the identifier kept', async () => {
    login.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'Authentication is missing.'));
    renderRoutes(routes, '/login');

    const user = await fillAndSubmit('speedy', 'wrong-password');

    expect(await screen.findByRole('heading', { level: 2, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to sign in. Check your details and try again.',
    );

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByLabelText('Username or email')).toHaveValue('speedy');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.getByLabelText('Password')).toHaveFocus();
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

  it('offers to resend the verification email only after a rejected sign-in', async () => {
    login.mockRejectedValueOnce(new ApiError(401, 'UNAUTHORIZED', 'Authentication is missing.'));
    login.mockRejectedValueOnce(new ApiError(503, 'UNAVAILABLE', 'Unavailable.'));
    const router = renderRoutes(routes, '/login');

    const user = await fillAndSubmit('cuber@example.com', 'wrong-password');
    const resend = await screen.findByRole('link', { name: 'Resend verification email' });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    expect(resend).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Resend verification email' }),
    ).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('prefills the identifier passed by the verification screen', () => {
    renderRoutes(routes, { pathname: '/login', state: { identifier: 'new@example.com' } });

    expect(screen.getByLabelText('Username or email')).toHaveValue('new@example.com');
  });

  it.each([
    ['logout', 'You have signed out.'],
    ['logout-pending', 'Cubiland will finish signing you out the next time it connects.'],
    ['expired', 'Sign in again to continue.'],
    ['other-tab', 'You signed out in another tab.'],
  ] as const)('explains a %s sign-out', (reason, message) => {
    useAuthStore.setState({ signOutReason: reason });
    renderRoutes(routes, '/login');

    expect(screen.getByRole('status')).toHaveTextContent(message);
  });
});
