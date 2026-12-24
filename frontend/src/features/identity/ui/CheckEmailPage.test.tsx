import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '../test/fixtures';
import { renderRoutes } from '../test/renderRoutes';
import { CheckEmailPage } from './CheckEmailPage';
import { RESEND_COOLDOWN_SECONDS } from './SendAgain';

const routes = [
  { path: '/check-email', element: <CheckEmailPage /> },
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

  function passSeconds(seconds: number) {
    act(() => {
      vi.advanceTimersByTime(seconds * 1000);
    });
  }

  function passCooldown() {
    passSeconds(RESEND_COOLDOWN_SECONDS);
  }

  it('shows the address and where to look', () => {
    renderRoutes(routes, entry);

    expect(screen.getByRole('heading', { level: 1, name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByText(/We sent a link to/)).toHaveTextContent('cuber@example.com');
    expect(screen.getByText('Nothing there? Look in your spam folder.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Use another address' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('counts the time that the tab spent asleep', () => {
    renderRoutes(routes, entry);
    // The clock goes on, but no timer runs until the tab is back.
    vi.setSystemTime(Date.now() + 2 * RESEND_COOLDOWN_SECONDS * 1000);
    passSeconds(1);

    expect(screen.getByRole('button', { name: 'Send it again' })).toBeEnabled();
  });

  it('counts down before the email can be sent again', () => {
    renderRoutes(routes, entry);

    expect(screen.getByRole('button', { name: 'Send it again in 1:00' })).toBeDisabled();

    passSeconds(15);
    expect(screen.getByRole('button', { name: 'Send it again in 0:45' })).toBeDisabled();

    passCooldown();
    expect(screen.getByRole('button', { name: 'Send it again' })).toBeEnabled();
  });

  it('sends the email again without claiming that it arrives, and counts down anew', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    renderRoutes(routes, entry);
    passCooldown();

    await userEvent.click(screen.getByRole('button', { name: 'Send it again' }));

    expect(await screen.findByText(/a new link is on its way/)).toHaveTextContent(
      'If cuber@example.com still has to be confirmed',
    );
    expect(screen.getByRole('button', { name: 'Send it again in 1:00' })).toBeDisabled();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/resend-verification');
    expect(init?.body).toBe('{"email":"cuber@example.com"}');
  });

  it('reports a failed resend', async () => {
    fetchMock.mockResolvedValue(jsonResponse(429));
    renderRoutes(routes, entry);
    passCooldown();

    await userEvent.click(screen.getByRole('button', { name: 'Send it again' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts.');
    expect(screen.getByRole('button', { name: 'Send it again' })).toBeEnabled();
  });

  it('sends a visitor without a registration back to the form', () => {
    renderRoutes(routes, '/check-email');

    expect(screen.getByText('Registration')).toBeInTheDocument();
  });
});
