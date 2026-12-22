import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { CheckEmailPage } from './CheckEmailPage';
import { ResendVerificationPage } from './ResendVerificationPage';
import { VerifyEmailPage } from './VerifyEmailPage';

const routes = [
  {
    path: '/verify-email',
    element: (
      <StrictMode>
        <VerifyEmailPage />
      </StrictMode>
    ),
  },
  { path: '/resend-verification', element: <ResendVerificationPage /> },
  { path: '/check-email', element: <CheckEmailPage /> },
  { path: '/', element: <p>Home</p> },
];

describe('VerifyEmailPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('verifies the token once, confirms it and drops it from the address', async () => {
    fetchMock.mockResolvedValue(jsonResponse(204));
    const router = renderRoutes(routes, '/verify-email?token=abc');

    expect(screen.getByRole('status')).toHaveTextContent('Verifying your email…');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Email verified' }),
    ).toBeInTheDocument();

    // StrictMode runs the effect twice, but the token works only once.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/verify-email');
    expect(init?.body).toBe('{"token":"abc"}');
    expect(router.state.location.search).toBe('');

    await userEvent.click(screen.getByRole('link', { name: 'Continue to Cubiland' }));
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('offers a new link when the token is rejected', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(jsonResponse(400));
    fetchMock.mockResolvedValueOnce(jsonResponse(204));
    renderRoutes(routes, '/verify-email?token=old');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Verification link expired' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'This link has expired or was already used.',
    );

    await user.type(screen.getByLabelText('Email address'), 'cuber@example.com');
    await user.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByText('New link requested')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'cuber@example.com' })).toBeInTheDocument();
  });

  it('retries the same link after a failure that did not judge it', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValueOnce(jsonResponse(204));
    renderRoutes(routes, '/verify-email?token=abc');

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeInTheDocument();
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
    const router = renderRoutes(routes, '/verify-email?token=abc');

    await act(() => router.navigate('/'));
    await act(async () => {
      answer(jsonResponse(204));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('asks for the address when opened without a token', () => {
    renderRoutes(routes, '/verify-email');

    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
