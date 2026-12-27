import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequireAuth, useAuthStore } from '@/features/identity';
import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { premiumAnswers, subscription } from '@/features/premium/test/fixtures';
import { ApiError } from '@/services/api';
import { useToastStore } from '@/shared/ui/Toast/toastStore';
import { setCsrfCookie } from '@/test/cookies';

import { AccountPage } from './AccountPage';

const EMAIL = 'speedy@example.com';
const PHONE = {
  id: 'phone',
  browser: 'Firefox',
  system: 'Android',
  last_used_at: '2026-12-01T12:00:00Z',
  is_current: false,
};
const LAPTOP = {
  id: 'laptop',
  browser: 'Chrome',
  system: 'Windows',
  last_used_at: '2026-11-30T12:00:00Z',
  is_current: true,
};
const SESSIONS = [PHONE, LAPTOP];

function renderAccount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const element = (
    <QueryClientProvider client={client}>
      <AccountPage />
    </QueryClientProvider>
  );
  return renderRoutes(
    [
      // Its redirect must not win over the page that a deleted account leads to.
      { element: <RequireAuth />, children: [{ path: '/account', element }] },
      { path: '/', element: <p>Start page</p> },
      { path: '/login', element: <p>Sign-in page</p> },
    ],
    '/account',
  );
}

/** The lessons and the account, with the given answers in place of those. */
function stubAccount(answers: Parameters<typeof stubApi>[0] = {}) {
  return stubApi(
    {
      '/auth/account': { status: 200, body: { email: EMAIL } },
      '/auth/sessions': { status: 200, body: SESSIONS },
      '/learning/reminder': { status: 200, body: { reminder: null } },
      ...answers,
    },
    { opened: ['notation'] },
  );
}

describe('AccountPage', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
    stubAccount();
  });
  afterEach(() => vi.unstubAllGlobals());

  const row = (name: string) => {
    const value = screen.getByText(name, { selector: 'dt' }).nextElementSibling;
    return within(value as HTMLElement);
  };

  describe('the plan', () => {
    it('is not there while Premium is switched off', async () => {
      renderAccount();
      await row('Email').findByText(EMAIL);

      expect(screen.queryByText('Plan')).not.toBeInTheDocument();
    });

    it('leads from the free one to Premium', async () => {
      stubAccount(premiumAnswers(null));
      renderAccount();

      expect(await screen.findByText('Free')).toBeInTheDocument();
      expect(row('Plan').getByRole('link', { name: 'See Premium' })).toHaveAttribute(
        'href',
        '/premium',
      );
    });

    it.each([
      [{}, 'Paid every year, next on 26 December 2027.'],
      [{ is_cancelled: true }, 'Cancelled. You have it until 26 December 2027.'],
      [{ is_past_due: true }, 'The last payment failed. Check how you pay, or Premium ends.'],
    ])('says how it goes on (%o)', async (changes, expected) => {
      stubAccount(premiumAnswers({ ...subscription, ...changes }));
      renderAccount();

      expect(await screen.findByText(expected)).toBeInTheDocument();
    });

    it('says if the page for changing it does not open', async () => {
      stubAccount({ ...premiumAnswers(subscription), 'POST /premium/portal': { status: 503 } });
      renderAccount();

      await userEvent.click(await screen.findByRole('button', { name: 'Manage your plan' }));

      expect(await screen.findAllByText(/Your plan could not be opened/)).not.toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Manage your plan' })).toBeEnabled();
    });
  });

  it('shows the profile and the account, and leads to editing', async () => {
    setAuthState('authenticated', { ...testUser, bio: 'CFOP, mostly 3×3×3.' });
    renderAccount();

    expect(screen.getByRole('heading', { level: 1, name: 'Speedy Cuber' })).toBeInTheDocument();
    expect(screen.getByText('@speedy')).toBeInTheDocument();
    expect(screen.getByText('CFOP, mostly 3×3×3.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute(
      'href',
      '/account/edit',
    );
    expect(row('Username').getByText('speedy')).toBeInTheDocument();
    expect(await row('Email').findByText(EMAIL)).toBeInTheDocument();
  });

  it('shows the lessons as the activity', async () => {
    renderAccount();

    const activity = screen.getByRole('region', { name: 'Your activity' });

    expect(await within(activity).findByRole('link', { name: 'Notation' })).toBeInTheDocument();
    expect(within(activity).getByText('Lesson 1 started')).toBeInTheDocument();
  });

  it('makes the profile public, and copies its link', async () => {
    // This also puts a clipboard in the browser.
    const user = userEvent.setup();
    const { answers } = stubAccount({ '/users/me': 'network-error' });
    renderAccount();
    const profile = within(screen.getByRole('region', { name: 'Public profile' }));
    const isPublic = profile.getByRole('switch', { name: 'Public profile' });
    expect(isPublic).not.toBeChecked();
    expect(profile.getByRole('link', { name: 'See your profile' })).toHaveAttribute(
      'href',
      '/people/speedy',
    );

    await user.click(isPublic);
    expect(await screen.findByText('Your profile was not changed')).toBeInTheDocument();
    expect(isPublic).not.toBeChecked();
    expect(profile.queryByRole('button', { name: 'Copy the link' })).not.toBeInTheDocument();

    answers['/users/me'] = { status: 200, body: { ...testUser, is_public: true } };
    await user.click(isPublic);
    await user.click(await profile.findByRole('button', { name: 'Copy the link' }));

    expect(isPublic).toBeChecked();
    expect(await navigator.clipboard.readText()).toBe('http://localhost:3000/people/speedy');
    expect(await screen.findByText('Link copied')).toBeInTheDocument();
  });

  it('tells users that an administrator has hidden their profile', () => {
    setAuthState('authenticated', { ...testUser, is_public: true, is_hidden: true });
    renderAccount();

    expect(screen.getByText(/^An administrator has hidden your profile/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy the link' })).not.toBeInTheDocument();
  });

  it('loads the email address again when it is missing', async () => {
    const { answers } = stubAccount({ '/auth/account': 'network-error' });
    renderAccount();
    expect(await row('Email').findByText('It could not be loaded.')).toBeInTheDocument();

    answers['/auth/account'] = { status: 200, body: { email: EMAIL } };
    await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

    expect(await row('Email').findByText(EMAIL)).toBeInTheDocument();
  });

  it.each([
    ['2026-12-01T12:00:00Z', /^Last changed on 1 December/],
    [null, 'Not changed since you signed up'],
  ])('says when the password was changed: %s', async (password_changed_at, text) => {
    stubAccount({
      '/auth/account': { status: 200, body: { email: EMAIL, password_changed_at } },
    });
    renderAccount();

    expect(await row('Password').findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change the password' })).toHaveAttribute(
      'href',
      '/account/password',
    );
  });

  it('shows which new address waits for its link', async () => {
    stubAccount({
      '/auth/account': {
        status: 200,
        body: { email: EMAIL, password_changed_at: null, pending_email: 'faster@example.com' },
      },
    });
    renderAccount();

    expect(await row('Email').findByText(EMAIL)).toBeInTheDocument();
    expect(
      row('Email').getByText(
        'Open the link that we sent to faster@example.com to use that address.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Change the email' })).toHaveAttribute(
      'href',
      '/account/email',
    );
  });

  describe('signed-in devices', () => {
    const devices = async () => {
      await screen.findByText('This device');
      const section = screen.getByRole('region', { name: 'Signed-in devices' });
      return within(section)
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    };
    const signOutThere = () =>
      userEvent.click(screen.getByRole('button', { name: 'Sign out Firefox on Android' }));

    it('shows this device first and the others with their last use', async () => {
      const unknown = { ...PHONE, id: 'unknown', browser: null, system: null };
      stubAccount({ '/auth/sessions': { status: 200, body: [...SESSIONS, unknown] } });
      renderAccount();

      const [own, phone, other] = await devices();
      expect(own).toBe('Chrome on WindowsThis device');
      expect(phone).toMatch(/^Firefox on AndroidLast used on 1 December/);
      expect(other).toMatch(/^Unknown device/);
    });

    it.each([204, 404])('signs out on another device after an answer of %i', async (status) => {
      stubAccount({ '/auth/sessions/phone': { status } });
      renderAccount();
      await devices();
      await signOutThere();

      await waitFor(async () => expect(await devices()).toHaveLength(1));
      expect(screen.getByRole('heading', { name: 'Signed-in devices' })).toHaveFocus();
      expect(useToastStore.getState().toasts).toMatchObject([
        { title: 'Firefox on Android is signed out' },
      ]);
    });

    it('leaves the focus alone when it has moved on', async () => {
      stubAccount({ '/auth/sessions/phone': { status: 204 } });
      renderAccount();
      await devices();
      const elsewhere = screen.getByRole('link', { name: 'Edit profile' });
      const signOut = screen.getByRole('button', { name: 'Sign out Firefox on Android' });
      act(() => {
        signOut.click();
        elsewhere.focus();
      });

      await waitFor(async () => expect(await devices()).toHaveLength(1));
      expect(elsewhere).toHaveFocus();
    });

    it('keeps the device when it could not be signed out', async () => {
      stubAccount({ '/auth/sessions/phone': { status: 503 } });
      renderAccount();
      await devices();
      await signOutThere();

      await waitFor(() =>
        expect(useToastStore.getState().toasts).toMatchObject([
          { title: 'Firefox on Android could not be signed out' },
        ]),
      );
      expect(await devices()).toHaveLength(2);
    });

    it('loads the list again after a failure', async () => {
      stubAccount({ '/auth/sessions': { status: 503 } });
      renderAccount();
      expect(await screen.findByText(/Your devices could not be loaded\./)).toBeInTheDocument();

      stubAccount();
      const section = screen.getByRole('region', { name: 'Signed-in devices' });
      await userEvent.click(within(section).getByRole('button', { name: 'Load again' }));

      expect(await devices()).toHaveLength(2);
    });
  });

  describe('your data', () => {
    const saved: { name: string; text: string }[] = [];

    beforeEach(() => {
      saved.length = 0;
      let blob: Blob;
      vi.stubGlobal(
        'URL',
        Object.assign(URL, {
          createObjectURL: (created: Blob) => {
            blob = created;
            return 'blob:data';
          },
          revokeObjectURL: vi.fn(),
        }),
      );
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        const name = this.download;
        void blob.text().then((text) => saved.push({ name, text }));
      });
    });
    afterEach(() => {
      setCsrfCookie(null);
      vi.restoreAllMocks();
    });

    const press = async (name: string) =>
      userEvent.click(await screen.findByRole('button', { name }));

    it('saves the data as a file', async () => {
      stubAccount({ '/users/me/data': { status: 200, body: { solves: [{ duration_ms: 1 }] } } });
      renderAccount();
      await press('Download your data');

      await waitFor(() => expect(saved).toHaveLength(1));
      expect(saved[0]?.name).toMatch(/^cubiland-data-\d{4}-\d{2}-\d{2}\.json$/);
      expect(JSON.parse(saved[0]?.text ?? '')).toEqual({ solves: [{ duration_ms: 1 }] });
    });

    it('says when the data could not be downloaded', async () => {
      stubAccount({ '/users/me/data': { status: 429 } });
      renderAccount();
      await press('Download your data');

      await waitFor(() =>
        expect(useToastStore.getState().toasts).toMatchObject([
          { title: 'Your data could not be downloaded' },
        ]),
      );
      expect(saved).toHaveLength(0);
    });

    it('says that the subscription ends with the account', async () => {
      stubAccount(premiumAnswers(subscription));
      renderAccount();
      await screen.findByRole('button', { name: 'Manage your plan' });

      await press('Delete account');

      expect(screen.getByRole('dialog')).toHaveTextContent(
        'your Premium subscription ends at once',
      );
    });

    it('says so as well when nobody knows whether there is one', async () => {
      stubAccount({ ...premiumAnswers(null), '/premium/me': { status: 503 } });
      renderAccount();
      await screen.findByRole('heading', { name: 'Your account' });

      await press('Delete account');

      await waitFor(() =>
        expect(screen.getByRole('dialog')).toHaveTextContent('a Premium subscription ends at once'),
      );
    });

    async function deleteWith(password: string) {
      await press('Delete account');
      const dialog = screen.getByRole('dialog', { name: 'Delete your account?' });
      const field = within(dialog).getByLabelText('Password');
      expect(field).toHaveFocus();
      if (password) await userEvent.type(field, password);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Delete account' }));
      return field;
    }

    it('deletes the account with its password and leads to the start page', async () => {
      stubAccount({ '/auth/account/delete': { status: 204 } });
      renderAccount();
      await deleteWith('a passphrase');

      expect(await screen.findByText('Start page')).toBeInTheDocument();
      const [, init] =
        vi.mocked(fetch).mock.calls.find(([url]) => String(url).endsWith('/account/delete')) ?? [];
      expect(init?.body).toBe('{"password":"a passphrase"}');
      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(useToastStore.getState().toasts).toMatchObject([{ title: 'Your account is deleted' }]);
    });

    it.each([
      ['', 'Enter your password.'],
      ['a guess', 'This is not your password.'],
    ])('keeps the account without its password: %j', async (password, message) => {
      stubAccount({ '/auth/account/delete': { status: 400 } });
      renderAccount();
      const field = await deleteWith(password);

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(field).toHaveFocus();
      expect(useAuthStore.getState().status).toBe('authenticated');
    });

    it('says that the account may be gone when no answer comes', async () => {
      setCsrfCookie('csrf-1');
      stubAccount({ '/auth/account/delete': 'network-error', '/auth/refresh': { status: 503 } });
      renderAccount();
      await deleteWith('a passphrase');

      expect(await screen.findByText(/Your account may already be deleted\./)).toBeInTheDocument();
      expect(useAuthStore.getState().status).toBe('authenticated');
    });
  });

  describe('signing out', () => {
    const logout = vi.fn<() => Promise<void>>();
    const logoutAll = vi.fn<() => Promise<void>>();

    beforeEach(() => {
      logout.mockReset().mockImplementation(async () => setAuthState('anonymous'));
      logoutAll.mockReset().mockResolvedValue(undefined);
      useAuthStore.setState({ logout, logoutAll });
    });

    async function openConfirmation() {
      await userEvent.click(await screen.findByRole('button', { name: 'Sign out everywhere' }));
      return within(screen.getByRole('dialog', { name: 'Sign out on every device?' }));
    }

    it('ends the session on this device', async () => {
      const router = renderAccount();

      await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

      expect(logout).toHaveBeenCalledTimes(1);
      expect(logoutAll).not.toHaveBeenCalled();
      expect(router.state.location.pathname).toBe('/login');
    });

    it('stays put when a newer session began before the sign-out finished', async () => {
      logout.mockResolvedValue(undefined);
      const router = renderAccount();

      await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

      expect(logout).toHaveBeenCalledTimes(1);
      expect(router.state.location.pathname).toBe('/account');
    });

    it('ends every session only after a confirmation', async () => {
      renderAccount();

      const first = await openConfirmation();
      await userEvent.click(first.getByRole('button', { name: 'Cancel' }));
      expect(logoutAll).not.toHaveBeenCalled();

      const second = await openConfirmation();
      await userEvent.click(second.getByRole('button', { name: 'Sign out everywhere' }));

      expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
      expect(logoutAll).toHaveBeenCalledTimes(1);
    });

    it.each([
      [new ApiError(503, 'UNAVAILABLE', 'Unavailable.'), 'You could not be signed out.'],
      [new ApiError(0, 'TIMEOUT', 'No answer.'), 'The server did not confirm the sign-out.'],
    ])('stays signed in and offers another try after %s', async (error, message) => {
      logoutAll.mockRejectedValue(error);
      renderAccount();

      const dialog = await openConfirmation();
      await userEvent.click(dialog.getByRole('button', { name: 'Sign out everywhere' }));

      expect(await dialog.findByRole('alert')).toHaveTextContent(message);
      expect(dialog.getByRole('button', { name: 'Sign out everywhere' })).toBeEnabled();
      expect(dialog.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    });

    it('can still be done when the lessons do not load', async () => {
      stubAccount({ '/courses': 'network-error' });
      renderAccount();

      expect(await screen.findByText(/Your activity did not load/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    });

    it('leaves nothing on the page once the user is gone', async () => {
      renderAccount();
      await screen.findByRole('button', { name: 'Sign out' });

      act(() => setAuthState('anonymous'));

      expect(screen.queryByRole('main')).not.toBeInTheDocument();
    });
  });
});
