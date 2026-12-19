import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setCsrfCookie } from '@/test/cookies';

import { jsonResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';

const routes = [
  { path: '/register', element: <RegisterPage /> },
  { path: '/login', element: <LoginPage /> },
];

const account = {
  id: '6f1c2a54-0d8e-4b8f-9d3a-1f2e3d4c5b6a',
  email: 'cuber@example.com',
  is_active: true,
  is_verified: false,
  username: 'speedy',
  display_name: 'speedy',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('RegisterPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    setCsrfCookie(null);
  });

  async function fillForm(fields: Partial<Record<string, string>> = {}) {
    const user = userEvent.setup();
    const values = {
      Email: 'cuber@example.com',
      Username: 'speedy',
      Password: 'correct-horse',
      ...fields,
    };
    for (const [label, value] of Object.entries(values)) {
      if (value) await user.type(screen.getByLabelText(label), value);
    }
    return user;
  }

  async function submit(user = userEvent.setup()) {
    await user.click(screen.getByRole('button', { name: 'Create account' }));
  }

  function lastBody() {
    const [, init] = fetchMock.mock.calls.at(-1) ?? [];
    return JSON.parse(String(init?.body)) as unknown;
  }

  it('renders the registration form', () => {
    renderRoutes(routes, '/register');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Create an account' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('shows field errors and focuses the first one without calling the API', async () => {
    renderRoutes(routes, '/register');
    const user = await fillForm({ Email: 'not-an-email', Password: 'short' });

    await submit(user);

    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('clears a field error once the field is edited', async () => {
    renderRoutes(routes, '/register');
    const user = await fillForm({ Username: 'a' });
    await submit(user);

    await user.type(screen.getByLabelText('Username'), 'b');

    expect(
      screen.queryByText('Use 3 to 30 letters, digits or underscores.'),
    ).not.toBeInTheDocument();
  });

  it('creates the account and asks the user to verify their email', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, account));
    renderRoutes(routes, '/register');
    const user = await fillForm({ 'Display name (optional)': '  Speedy Cuber ' });

    await submit(user);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Check your email' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Your account has been created.');
    expect(screen.getByText('cuber@example.com')).toBeInTheDocument();
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/register');
    expect(lastBody()).toEqual({
      email: 'cuber@example.com',
      username: 'speedy',
      password: 'correct-horse',
      display_name: 'Speedy Cuber',
    });
  });

  it('leaves out an empty display name', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, account));
    renderRoutes(routes, '/register');
    const user = await fillForm();

    await submit(user);

    await screen.findByRole('heading', { name: 'Check your email' });
    expect(lastBody()).not.toHaveProperty('display_name');
  });

  it('takes the new user to sign in with their email filled in', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, account));
    renderRoutes(routes, '/register');
    const user = await fillForm();
    await submit(user);

    await user.click(await screen.findByRole('link', { name: 'Go to sign in' }));

    expect(screen.getByLabelText('Email or username')).toHaveValue('cuber@example.com');
  });

  it('resends the verification email', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, account))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    renderRoutes(routes, '/register');
    const user = await fillForm();
    await submit(user);

    await user.click(await screen.findByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByText('We sent a new verification link.')).toBeInTheDocument();
    expect(lastBody()).toEqual({ email: 'cuber@example.com' });
  });

  it('reports a failed resend', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, account))
      .mockResolvedValueOnce(jsonResponse(429));
    renderRoutes(routes, '/register');
    const user = await fillForm();
    await submit(user);

    await user.click(await screen.findByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The email could not be sent.');
  });

  it('shows the loading state while the account is created', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderRoutes(routes, '/register');
    const user = await fillForm();

    await submit(user);

    expect(screen.getByRole('button', { name: 'Creating your account…' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('explains an existing account and keeps what was typed', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { error: { code: 'CONFLICT' } }));
    renderRoutes(routes, '/register');
    const user = await fillForm();

    await submit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email or username already exists.',
    );
    expect(screen.getByLabelText('Email')).toHaveValue('cuber@example.com');
    expect(screen.getByLabelText('Password')).toHaveValue('correct-horse');
  });

  it('shows field errors returned by the server', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'The request contains invalid data.',
          details: [{ field: 'username', message: 'Username is reserved.' }],
        },
      }),
    );
    renderRoutes(routes, '/register');
    const user = await fillForm();

    await submit(user);

    expect(await screen.findByText('Username is reserved.')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveFocus();
  });

  it('never implies the account exists when the service is down', async () => {
    fetchMock.mockResolvedValue(jsonResponse(503));
    renderRoutes(routes, '/register');
    const user = await fillForm();

    await submit(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Your account was not created.');
  });
});
