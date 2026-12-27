import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { AccountPage } from './AccountPage';
import { ChangeEmailPage } from './ChangeEmailPage';
import { ChangePasswordPage } from './ChangePasswordPage';

const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth?state=abc';
const ACCOUNT = {
  email: 'speedy@example.com',
  password_changed_at: null,
  pending_email: null,
  is_admin: false,
  has_password: true,
  google_email: null as string | null,
};
const CONNECTED = { ...ACCOUNT, google_email: 'cuber@gmail.com' };
const WITHOUT_PASSWORD = { ...CONNECTED, has_password: false };

function open(address: string, account: typeof ACCOUNT, answers: Parameters<typeof stubApi>[0]) {
  const api = stubApi({
    '/auth/account': { status: 200, body: account },
    '/auth/google/identity': { status: 410 },
    '/auth/google/start': { status: 200, body: { url: GOOGLE } },
    '/auth/sessions': { status: 200, body: [] },
    '/features': { status: 200, body: { chat: false, premium: false, google_sign_in: true } },
    '/learning/reminder': { status: 200, body: { reminder: null } },
    ...answers,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (element: ReactElement) => (
    <QueryClientProvider client={client}>{element}</QueryClientProvider>
  );
  const router = renderRoutes(
    [
      { path: '/account', element: page(<AccountPage />) },
      { path: '/account/email', element: page(<ChangeEmailPage />) },
      { path: '/account/password', element: page(<ChangePasswordPage />) },
      { path: '/', element: <p>Start page</p> },
    ],
    address,
  );
  return { ...api, router };
}

function sent(path: string): unknown {
  const call = vi.mocked(fetch).mock.calls.find(([url]) => String(url).endsWith(path));
  return call && JSON.parse(String(call[1]?.body));
}

const row = async () => (await screen.findByText('Google')).parentElement!;
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

describe('The Google account of a user', () => {
  const assign = vi.fn<(url: string) => void>();
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
    vi.stubGlobal('location', { ...window.location, assign });
  });
  afterEach(() => {
    assign.mockReset();
    vi.unstubAllGlobals();
  });

  it('is not shown while the sign-in with Google is off', async () => {
    open('/account', ACCOUNT, {
      '/features': { status: 200, body: { chat: false, premium: false, google_sign_in: false } },
    });
    expect(await screen.findByText(ACCOUNT.email)).toBeInTheDocument();
    expect(screen.queryByText('Google')).not.toBeInTheDocument();
  });

  it('is chosen at Google first', async () => {
    open('/account', ACCOUNT, {});
    expect(await row()).toHaveTextContent('Not connected');

    await click('Connect Google');
    await click('Continue with Google');
    await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE));
    expect(sent('/auth/google/start')).toEqual({ purpose: 'CONNECT', return_to: '/account' });
  });

  it('is connected with the password on the way back', async () => {
    const { answers, router } = open('/account?google=connect', ACCOUNT, {
      '/auth/google/identity': { status: 200, body: { email: 'cuber@gmail.com' } },
      '/auth/google/connect': { status: 204 },
    });

    const dialog = await screen.findByRole('dialog', { name: 'Connect Google' });
    expect(await within(dialog).findByText(/cuber@gmail\.com will open/)).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    await userEvent.type(within(dialog).getByLabelText('Password'), 'a passphrase');
    answers['/auth/account'] = { status: 200, body: CONNECTED };
    await userEvent.click(within(dialog).getByRole('button', { name: 'Connect' }));

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(sent('/auth/google/connect')).toEqual({ password: 'a passphrase' });
    expect(await row()).toHaveTextContent('cuber@gmail.com');
  });

  it.each([
    [400, 'This is not your password.'],
    [409, 'This Google account already opens another account.'],
    [410, 'This took too long. Choose the Google account again.'],
  ])('is not connected after an answer with the status %i', async (status, message) => {
    open('/account?google=connect', ACCOUNT, {
      '/auth/google/identity': { status: 200, body: { email: 'cuber@gmail.com' } },
      '/auth/google/connect': { status },
    });

    await userEvent.type(await screen.findByLabelText('Password'), 'a passphrase');
    await click('Connect');
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('is disconnected with the password', async () => {
    const { answers } = open('/account', CONNECTED, {
      '/auth/google/disconnect': { status: 204 },
    });
    await click('Disconnect Google');
    await userEvent.type(await screen.findByLabelText('Password'), 'a passphrase');
    answers['/auth/account'] = { status: 200, body: ACCOUNT };
    await click('Disconnect');

    expect(sent('/auth/google/disconnect')).toEqual({ password: 'a passphrase' });
    await waitFor(async () => expect(await row()).toHaveTextContent('Not connected'));
  });

  it('says that it did not work', async () => {
    open('/account?google=failed', ACCOUNT, {});
    await waitFor(() =>
      expect(useToastStore.getState().toasts).toMatchObject([
        { title: 'That did not work with Google' },
      ]),
    );
  });

  describe('without a password', () => {
    it('stays connected until there is one', async () => {
      open('/account', WITHOUT_PASSWORD, { '/auth/password/forgot': { status: 204 } });
      expect(await row()).toHaveTextContent('It is your only way in.');
      expect(screen.queryByRole('button', { name: 'Disconnect Google' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('link', { name: 'Choose a password' }));
      expect(screen.getByRole('heading', { name: 'Choose a password' })).toBeInTheDocument();
      await click('Send the link');
      await waitFor(() =>
        expect(useToastStore.getState().toasts).toMatchObject([
          { title: 'We have sent you a link' },
        ]),
      );
      expect(sent('/auth/password/forgot')).toEqual({ email: ACCOUNT.email });
    });

    it('confirms that the account is deleted', async () => {
      open('/account', WITHOUT_PASSWORD, {});
      await click('Delete account');
      const dialog = screen.getByRole('dialog', { name: 'Delete your account?' });
      expect(dialog).toHaveTextContent('To show that it is you, go on as cuber@gmail.com.');
      expect(within(dialog).queryByRole('button', { name: 'Delete account' })).toBeNull();

      await click('Continue with Google');
      await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE));
      expect(sent('/auth/google/start')).toEqual({ purpose: 'CONFIRM', return_to: '/account' });
    });

    it('is asked once more before the account is gone', async () => {
      open('/account?google=confirmed', WITHOUT_PASSWORD, {
        '/auth/account/delete': { status: 204 },
      });
      const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' });
      expect(within(dialog).queryByLabelText('Password')).toBeNull();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Delete account' }));

      expect(await screen.findByText('Start page')).toBeInTheDocument();
      expect(sent('/auth/account/delete')).toEqual({});
    });

    it.each(['/account/email', '/account/password'])(
      'is not asked for a password on %s when the account did not load',
      async (address) => {
        const { answers } = open(address, WITHOUT_PASSWORD, { '/auth/account': 'network-error' });
        expect(await screen.findByText('Your account did not load')).toBeInTheDocument();
        expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();

        answers['/auth/account'] = { status: 200, body: WITHOUT_PASSWORD };
        await click('Load it again');

        expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
        expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
      },
    );

    it('is not asked for a password to delete an account that did not load', async () => {
      const { answers } = open('/account', WITHOUT_PASSWORD, { '/auth/account': 'network-error' });
      await click('Delete account');
      const question = within(await screen.findByRole('dialog'));
      expect(question.getByText(/Your account did not load/)).toBeInTheDocument();
      expect(question.queryByLabelText('Password')).not.toBeInTheDocument();
      expect(question.queryByRole('button', { name: 'Delete account' })).not.toBeInTheDocument();

      answers['/auth/account'] = { status: 200, body: WITHOUT_PASSWORD };
      await userEvent.click(question.getByRole('button', { name: 'Load it again' }));

      expect(await question.findByRole('button', { name: /Google/ })).toBeInTheDocument();
    });

    it('has to be shown again if it was another one', async () => {
      open('/account?google=confirmed', WITHOUT_PASSWORD, {
        '/auth/account/delete': { status: 400 },
      });
      const dialog = await screen.findByRole('dialog', { name: 'Delete your account?' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Delete account' }));

      expect(await within(dialog).findByText(/That was another Google account/)).toBeVisible();
      expect(
        within(dialog).getByRole('button', { name: 'Continue with Google' }),
      ).toBeInTheDocument();
    });

    it('confirms that the email is changed', async () => {
      open('/account/email', WITHOUT_PASSWORD, {});
      await click('Continue with Google');
      await waitFor(() => expect(assign).toHaveBeenCalledWith(GOOGLE));
      expect(screen.queryByLabelText('New email')).not.toBeInTheDocument();
      expect(sent('/auth/google/start')).toEqual({
        purpose: 'CONFIRM',
        return_to: '/account/email',
      });
    });

    it('is enough to change the email on the way back', async () => {
      open('/account/email?google=confirmed', WITHOUT_PASSWORD, {
        '/auth/email/change': { status: 400 },
      });
      await userEvent.type(await screen.findByLabelText('New email'), 'new@example.com');
      expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
      await click('Send the link');
      expect(await screen.findByText(/That was another Google account/)).toBeInTheDocument();
      expect(sent('/auth/email/change')).toEqual({ new_email: 'new@example.com' });
    });
  });
});
