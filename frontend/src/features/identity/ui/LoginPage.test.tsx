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

describe('LoginPage', () => {
  let login: ReturnType<typeof vi.fn<(credentials: LoginCredentials) => Promise<CurrentUser>>>;

  beforeEach(() => {
    setAuthState('anonymous');
    login = vi
      .fn<(credentials: LoginCredentials) => Promise<CurrentUser>>()
      .mockResolvedValue(testUser);
    useAuthStore.setState({ login });
  });

  afterEach(() => {
    act(() => useToastStore.getState().toasts.forEach((item) => toast.dismiss(item.id)));
  });

  async function fillAndSubmit(identifier: string, password: string) {
    const user = userEvent.setup();
    if (identifier) await user.type(screen.getByLabelText('Email or username'), identifier);
    if (password) await user.type(screen.getByLabelText('Password'), password);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
  }

  it('renders the sign-in form', () => {
    renderRoutes(routes, '/login');

    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email or username')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('asks for missing fields without calling the API', async () => {
    renderRoutes(routes, '/login');

    await fillAndSubmit('', '');

    expect(screen.getByText('Enter your email or username.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email or username')).toHaveFocus();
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

  it('shows the loading state while signing in', async () => {
    login.mockReturnValue(new Promise(() => {}));
    renderRoutes(routes, '/login');

    await fillAndSubmit('speedy', 'correct-horse');

    const button = screen.getByRole('button', { name: 'Signing in…' });
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('explains rejected credentials and clears only the password', async () => {
    login.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'Authentication is missing.'));
    renderRoutes(routes, '/login');

    await fillAndSubmit('speedy', 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to sign in. Check your details and try again.',
    );
    expect(screen.getByLabelText('Email or username')).toHaveValue('speedy');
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

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('prefills the identifier passed by the registration screen', () => {
    renderRoutes(routes, { pathname: '/login', state: { identifier: 'new@example.com' } });

    expect(screen.getByLabelText('Email or username')).toHaveValue('new@example.com');
  });

  it.each([
    ['logout', 'You have signed out.'],
    ['expired', 'Your session has expired.'],
    ['other-tab', 'You signed out in another tab.'],
  ] as const)('explains a %s sign-out', (reason, message) => {
    useAuthStore.setState({ signOutReason: reason });
    renderRoutes(routes, '/login');

    expect(screen.getByRole('status')).toHaveTextContent(message);
  });
});
