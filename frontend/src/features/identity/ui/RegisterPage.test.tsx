import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { RegisterPage } from './RegisterPage';

function CheckEmailProbe() {
  const location = useLocation();
  return <p>Check email for {(location.state as { email: string }).email}</p>;
}

const routes = [
  { path: '/register', element: <RegisterPage /> },
  { path: '/check-email', element: <CheckEmailProbe /> },
  { path: '/login', element: <p>Sign-in page</p> },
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

const VALID = {
  Username: 'speedy',
  Email: 'cuber@example.com',
  Password: 'correct-horse',
};

describe('RegisterPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  async function fillAndSubmit(fields: Partial<typeof VALID> = {}) {
    const user = userEvent.setup();
    for (const [label, value] of Object.entries({ ...VALID, ...fields })) {
      if (value) await user.type(screen.getByLabelText(label), value);
    }
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    return user;
  }

  function lastBody() {
    const [, init] = fetchMock.mock.calls.at(-1) ?? [];
    return JSON.parse(String(init?.body)) as unknown;
  }

  it('does not pull the user back when they left before the answer', async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const router = renderRoutes(routes, '/register');

    await fillAndSubmit();
    // So that the answer is never about something else than what the field says.
    expect(screen.getByLabelText('Username')).toHaveAttribute('readonly');
    await act(() => router.navigate('/login'));
    await act(async () => {
      answer(jsonResponse(201, account));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(router.state.location.pathname).toBe('/login');
  });

  it('takes the way back along to the sign-in page', async () => {
    const router = renderRoutes(routes, { pathname: '/register', state: { from: '/settings' } });
    await userEvent.click(screen.getByRole('link', { name: 'Sign in' }));

    expect(router.state.location).toMatchObject({
      pathname: '/login',
      state: { from: '/settings' },
    });
  });

  it('shows the fields in the design order', () => {
    renderRoutes(routes, '/register');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Create your account' }),
    ).toBeInTheDocument();
    const order = [...document.querySelectorAll('label')].map((label) => label.textContent);
    expect(order).toEqual(['Username', 'Email', 'Password']);
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('At least 8 characters.');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('shows field errors and focuses the first one without calling the API', async () => {
    renderRoutes(routes, '/register');

    await fillAndSubmit({ Username: 'a', Password: 'short' });

    expect(screen.getByText('Use 3 to 30 letters, digits or underscores.')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('clears a field error once the field is edited', async () => {
    renderRoutes(routes, '/register');
    const user = await fillAndSubmit({ Username: 'a' });

    await user.type(screen.getByLabelText('Username'), 'b');

    expect(
      screen.queryByText('Use 3 to 30 letters, digits or underscores.'),
    ).not.toBeInTheDocument();
  });

  it('keeps focus in the field being corrected', async () => {
    renderRoutes(routes, '/register');
    const user = await fillAndSubmit({ Username: 'a', Password: 'short' });

    // Clearing the username error leaves the password as the first
    // error; focus must not jump there while the user is typing.
    await user.type(screen.getByLabelText('Username'), 'bc');

    expect(screen.getByLabelText('Username')).toHaveFocus();
    expect(screen.getByLabelText('Username')).toHaveValue('abc');
  });

  it('creates the account and goes to the verification screen', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, account));
    renderRoutes(routes, '/register');

    await fillAndSubmit();

    expect(await screen.findByText('Check email for cuber@example.com')).toBeInTheDocument();
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/register');
    expect(lastBody()).toEqual({
      email: 'cuber@example.com',
      username: 'speedy',
      password: 'correct-horse',
    });
  });

  it('says that it is creating the account, and sends the form only once', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderRoutes(routes, '/register');

    const user = await fillAndSubmit();
    await user.type(screen.getByLabelText('Email'), '{Enter}');

    expect(screen.getByRole('button', { name: 'Creating your account' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('says above the form that the account exists, and keeps what was typed', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { error: { code: 'CONFLICT' } }));
    renderRoutes(routes, '/register');
    await fillAndSubmit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Review your details and try again. Already registered? Sign in instead.',
    );
    expect(screen.getByLabelText('Username')).toHaveValue('speedy');
    expect(screen.getByLabelText('Email')).toHaveValue('cuber@example.com');
    expect(screen.getByLabelText('Password')).toHaveValue('correct-horse');
  });

  it('asks for another password when the server refuses it without naming a field', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, { error: { code: 'VALIDATION_ERROR', message: '', details: [] } }),
    );
    renderRoutes(routes, '/register');

    await fillAndSubmit({ Password: 'password1' });

    expect(
      await screen.findByText('This password is too common. Choose another.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveFocus();
  });

  it('shows field errors returned by the server on the form', async () => {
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

    await fillAndSubmit();

    expect(await screen.findByText('Username is reserved.')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveFocus();
  });

  it('does not claim the account was not created after a 503', async () => {
    // The backend can answer 503 after saving the account, when sending the
    // verification email failed.
    fetchMock.mockResolvedValue(jsonResponse(503));
    renderRoutes(routes, '/register');

    await fillAndSubmit();

    expect(
      await screen.findByText(
        /If a verification email from Cubiland arrives, your account was created/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/not created/)).not.toBeInTheDocument();
  });
});
