import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequireAuth, ResetPasswordPage, useAuthStore } from '@/features/identity';
import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { useToastStore } from '@/shared/ui/Toast/toastStore';
import { setCsrfCookie } from '@/test/cookies';

import { ChangePasswordPage } from './ChangePasswordPage';

const EMAIL = 'speedy@example.com';
const CURRENT = 'the current passphrase';
const NEW = 'another long passphrase';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderRoutes(
    [
      {
        // Its redirect must not win over the page that confirms the change.
        element: <RequireAuth />,
        children: [
          {
            path: '/account/password',
            element: (
              <QueryClientProvider client={client}>
                <ChangePasswordPage />
              </QueryClientProvider>
            ),
          },
        ],
      },
      { path: '/login', element: <p>Sign-in page</p> },
      { path: '/account', element: <p>Account</p> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
    ],
    '/account/password',
  );
}

const stub = (answers: Parameters<typeof stubApi>[0] = {}) =>
  stubApi({
    '/auth/account': { status: 200, body: { email: EMAIL, has_password: true } },
    '/auth/password/change': { status: 204 },
    '/auth/password/forgot': { status: 204 },
    ...answers,
  });

const requests = (path: string) =>
  vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith(path));

async function change(current: string, next: string) {
  const field = await screen.findByLabelText('Current password');
  if (current) await userEvent.type(field, current);
  if (next) await userEvent.type(screen.getByLabelText('New password'), next);
  await userEvent.click(screen.getByRole('button', { name: 'Save password' }));
}

describe('ChangePasswordPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
    stub();
  });
  afterEach(() => {
    setCsrfCookie(null);
    vi.unstubAllGlobals();
  });

  it('saves the new password and signs out', async () => {
    renderPage();
    await change(CURRENT, NEW);

    expect(
      await screen.findByRole('heading', { name: 'Your new password is saved' }),
    ).toBeInTheDocument();
    expect(requests('/password/change')[0]?.[1]?.body).toBe(
      JSON.stringify({ current_password: CURRENT, new_password: NEW }),
    );
    await waitFor(() => expect(useAuthStore.getState().status).toBe('anonymous'));
  });

  it.each([
    ['', NEW, 'Current password', 'Enter your current password.'],
    [CURRENT, 'short', 'New password', 'Use at least 8 characters.'],
    [CURRENT, CURRENT, 'New password', 'This is your current password. Choose another.'],
  ])('checks the passwords first: %j, %j', async (current, next, label, message) => {
    renderPage();
    await change(current, next);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(label)).toHaveFocus();
    expect(requests('/password/change')).toHaveLength(0);
  });

  it.each([
    [400, 'Current password', 'This is not your current password.'],
    [422, 'New password', 'This password is too common. Choose another.'],
  ])('shows at which password an answer of %i is about', async (status, label, message) => {
    stub({ '/auth/password/change': { status } });
    renderPage();
    await change(CURRENT, NEW);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(label)).toHaveFocus();
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('says that the password may be saved when no answer comes', async () => {
    setCsrfCookie('csrf-1');
    stub({ '/auth/password/change': 'network-error', '/auth/refresh': { status: 503 } });
    renderPage();
    await change(CURRENT, NEW);

    expect(await screen.findByText(/Your new password may already be saved\./)).toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('signs out when the change ended the session although no answer came', async () => {
    setCsrfCookie('csrf-1');
    stub({ '/auth/password/change': 'network-error', '/auth/refresh': { status: 401 } });
    renderPage();
    await change(CURRENT, NEW);

    await waitFor(() => expect(useAuthStore.getState().status).toBe('anonymous'));
  });

  it('sends a link to someone who does not remember the password', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Get a link by email' }));

    expect(await screen.findByText('We have sent you a link')).toBeInTheDocument();
    expect(requests('/password/forgot')[0]?.[1]?.body).toBe(JSON.stringify({ email: EMAIL }));
  });

  it('says when the link could not be sent', async () => {
    stub({ '/auth/password/forgot': { status: 503 } });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Get a link by email' }));

    expect(await screen.findByText('The link could not be sent')).toBeInTheDocument();
  });
});
