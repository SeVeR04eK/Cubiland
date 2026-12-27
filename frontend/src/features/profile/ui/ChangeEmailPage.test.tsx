import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { ChangeEmailPage } from './ChangeEmailPage';

const NEW = 'faster@example.com';
const PASSWORD = 'the current passphrase';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderRoutes(
    [
      {
        path: '/account/email',
        element: (
          <QueryClientProvider client={client}>
            <ChangeEmailPage />
          </QueryClientProvider>
        ),
      },
      { path: '/account', element: <p>Account</p> },
    ],
    '/account/email',
  );
}

const stub = (answer: NonNullable<Parameters<typeof stubApi>[0]>[string] = { status: 204 }) =>
  stubApi({
    '/auth/account': { status: 200, body: { email: 'cuber@example.com', has_password: true } },
    '/auth/email/change': answer,
  });

const requests = () =>
  vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/email/change'));

async function ask(email: string, password: string) {
  const field = await screen.findByLabelText('New email');
  if (email) await userEvent.type(field, email);
  if (password) await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Send the link' }));
}

describe('ChangeEmailPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
    stub();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for the link and leads back to the account', async () => {
    renderPage();
    await ask(` ${NEW} `, PASSWORD);

    expect(await screen.findByText('Account')).toBeInTheDocument();
    expect(requests()[0]?.[1]?.body).toBe(JSON.stringify({ new_email: NEW, password: PASSWORD }));
    expect(useToastStore.getState().toasts).toMatchObject([
      {
        title: 'We have sent you a link',
        description: `Open the email to ${NEW} to use this address.`,
      },
    ]);
  });

  it.each([
    ['', PASSWORD, 'New email'],
    ['not-an-address', PASSWORD, 'New email'],
    [NEW, '', 'Password'],
  ])('checks the fields first: %j, %j', async (email, password, label) => {
    renderPage();
    await ask(email, password);

    expect(screen.getByLabelText(label)).toHaveFocus();
    expect(screen.getByLabelText(label)).toBeInvalid();
    expect(requests()).toHaveLength(0);
  });

  it.each([
    [400, 'Password', 'This is not your password.'],
    [409, 'New email', 'An account already uses this address.'],
    [422, 'New email', 'Enter a valid email address.'],
  ])('shows at which field an answer of %i is about', async (status, label, message) => {
    stub({ status });
    renderPage();
    await ask(NEW, PASSWORD);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText(label)).toHaveFocus();
  });

  it('keeps what was typed when the server cannot be reached', async () => {
    stub('network-error');
    renderPage();
    await ask(NEW, PASSWORD);

    expect(await screen.findByText(/The server could not be reached\./)).toBeInTheDocument();
    expect(screen.getByLabelText('New email')).toHaveValue(NEW);
  });
});
