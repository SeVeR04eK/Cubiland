import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { ResendVerificationPage } from './ResendVerificationPage';

const routes = [
  { path: '/resend-verification', element: <ResendVerificationPage /> },
  { path: '/check-email', element: <p>Check email</p> },
  { path: '/login', element: <p>Sign-in page</p> },
];

describe('ResendVerificationPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  const submit = () =>
    userEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));

  it('requires a valid address before calling the API', async () => {
    renderRoutes(routes, '/resend-verification');

    await submit();
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveFocus();

    await userEvent.type(screen.getByLabelText('Email address'), 'cuber');
    await submit();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requests a link for the prefilled address and moves on to /check-email', async () => {
    fetchMock.mockResolvedValue(jsonResponse(204));
    const router = renderRoutes(routes, {
      pathname: '/resend-verification',
      state: { email: 'cuber@example.com' },
    });

    await submit();

    expect(await screen.findByText('Check email')).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe('{"email":"cuber@example.com"}');
    expect(router.state.location.state).toEqual({ email: 'cuber@example.com', resent: true });
  });

  it('does not pull the user back when they left before the answer', async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const router = renderRoutes(routes, {
      pathname: '/resend-verification',
      state: { email: 'cuber@example.com' },
    });

    await submit();
    await userEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
    await act(async () => {
      answer(jsonResponse(204));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(router.state.location.pathname).toBe('/login');
  });

  it('explains a failed request and keeps the address', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429));
    renderRoutes(routes, {
      pathname: '/resend-verification',
      state: { email: 'cuber@example.com' },
    });

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts.');
    expect(screen.getByLabelText('Email address')).toHaveValue('cuber@example.com');
    expect(screen.getByRole('button', { name: 'Resend verification email' })).toBeEnabled();
  });
});
