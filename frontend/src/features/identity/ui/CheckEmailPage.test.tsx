import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { CheckEmailPage, RESEND_COOLDOWN_SECONDS } from './CheckEmailPage';
import { LoginPage } from './LoginPage';

const routes = [
  { path: '/check-email', element: <CheckEmailPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <p>Registration</p> },
];

const entry = { pathname: '/check-email', state: { email: 'cuber@example.com' } };

describe('CheckEmailPage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  // One act per second: each tick schedules the next after React re-renders.
  function passSeconds(seconds: number) {
    for (let second = 0; second < seconds; second += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
  }

  function passCooldown() {
    passSeconds(RESEND_COOLDOWN_SECONDS);
  }

  it('shows the address and the pending verification status', () => {
    renderRoutes(routes, entry);

    expect(screen.getByRole('heading', { level: 1, name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByText("We've sent you a verification link.")).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'cuber@example.com' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Pending verificationYour account is waiting for email verification.',
    );
    expect(screen.getByRole('link', { name: 'Change email address' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('counts down before a resend is allowed', () => {
    renderRoutes(routes, entry);

    expect(screen.getByRole('button', { name: 'Resend verification email' })).toBeDisabled();
    expect(screen.getByText('You can resend in 01:00')).toBeInTheDocument();

    passSeconds(15);
    expect(screen.getByText('You can resend in 00:45')).toBeInTheDocument();

    passCooldown();
    expect(screen.getByRole('button', { name: 'Resend verification email' })).toBeEnabled();
    expect(screen.queryByText(/You can resend in/)).not.toBeInTheDocument();
  });

  it('resends the email, confirms it and restarts the countdown', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    renderRoutes(routes, entry);
    passCooldown();

    await userEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByText('Request received')).toBeInTheDocument();
    expect(
      screen.getByText(
        'If your account still needs verification, a new link is on its way. Use the most recent email.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Open the latest email/)).toBeInTheDocument();
    expect(screen.getByText('You can resend in 01:00')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/resend-verification');
    expect(init?.body).toBe('{"email":"cuber@example.com"}');
  });

  it('reports a failed resend', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429));
    renderRoutes(routes, entry);
    passCooldown();

    await userEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByText('Email could not be sent')).toBeInTheDocument();
  });

  it('goes to sign in with the email filled in', async () => {
    renderRoutes(routes, entry);

    await userEvent.click(screen.getByRole('link', { name: "I've verified my email" }));

    expect(screen.getByLabelText('Account identifier')).toHaveValue('cuber@example.com');
  });

  it('sends a visitor without a registration back to the form', () => {
    renderRoutes(routes, '/check-email');

    expect(screen.getByText('Registration')).toBeInTheDocument();
  });
});
