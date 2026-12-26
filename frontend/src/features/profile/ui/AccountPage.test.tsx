import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { ApiError } from '@/services/api';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { AccountPage } from './AccountPage';

const EMAIL = 'speedy@example.com';

function renderAccount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const element = (
    <QueryClientProvider client={client}>
      <AccountPage />
    </QueryClientProvider>
  );
  return renderRoutes(
    [
      { path: '/account', element },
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
      '/auth/password/forgot': { status: 204 },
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
