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
  'Display username': '',
  Password: 'correct-horse',
  'Confirm password': 'correct-horse',
  'Email address': 'cuber@example.com',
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
    await act(() => router.navigate('/login'));
    await act(async () => {
      answer(jsonResponse(201, account));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(router.state.location.pathname).toBe('/login');
  });

  it('renders the page heading and the fields in the design order', () => {
    renderRoutes(routes, '/register');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Create an account' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Start learning and keep your progress in one place.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Your account details' }),
    ).toBeInTheDocument();
    const labels = screen.getAllByRole('textbox').length + 2; // two password inputs
    expect(labels).toBe(5);
    const order = [...document.querySelectorAll('label')].map((label) => label.textContent);
    expect(order).toEqual([
      'Username',
      'Display username',
      'Email address',
      'Password',
      'Confirm password',
    ]);
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    // Hidden until the password recovery screens exist.
    expect(screen.queryByRole('link', { name: /recover access/i })).not.toBeInTheDocument();
  });

  it('shows field errors and focuses the first one without calling the API', async () => {
    renderRoutes(routes, '/register');

    await fillAndSubmit({ Username: 'a', 'Confirm password': 'different-pass' });

    expect(screen.getByText('Use 3 to 30 letters, digits or underscores.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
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
    const user = await fillAndSubmit({ Username: 'a', 'Confirm password': 'different-pass' });

    // Clearing the username error leaves the confirmation as the first
    // error; focus must not jump there while the user is typing.
    await user.type(screen.getByLabelText('Username'), 'bc');

    expect(screen.getByLabelText('Username')).toHaveFocus();
    expect(screen.getByLabelText('Username')).toHaveValue('abc');
  });

  it('creates the account and goes to the verification screen', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, account));
    renderRoutes(routes, '/register');

    await fillAndSubmit({ 'Display username': '  Speedy Cuber ' });

    expect(await screen.findByText('Check email for cuber@example.com')).toBeInTheDocument();
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/register');
    expect(lastBody()).toEqual({
      email: 'cuber@example.com',
      username: 'speedy',
      password: 'correct-horse',
      display_name: 'Speedy Cuber',
    });
  });

  it('leaves out an empty display name and never sends the confirmation', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, account));
    renderRoutes(routes, '/register');

    await fillAndSubmit();

    await screen.findByText('Check email for cuber@example.com');
    expect(lastBody()).toEqual({
      email: 'cuber@example.com',
      username: 'speedy',
      password: 'correct-horse',
    });
  });

  it('replaces the form with the loading panel while the account is created', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderRoutes(routes, '/register');

    await fillAndSubmit();

    expect(
      screen.getByRole('heading', { level: 2, name: 'Create an account' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Creating your account…')).toBeInTheDocument();
  });

  it('shows the error panel for an existing account and keeps what was typed', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { error: { code: 'CONFLICT' } }));
    renderRoutes(routes, '/register');
    const user = await fillAndSubmit();

    expect(
      await screen.findByText(
        'Review your details and try again. Already registered? Sign in instead.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByLabelText('Username')).toHaveValue('speedy');
    expect(screen.getByLabelText('Email address')).toHaveValue('cuber@example.com');
    expect(screen.getByLabelText('Password')).toHaveValue('correct-horse');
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
