import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { stubApi } from '@/features/learning/test/fixtures';
import { premiumAnswers } from '@/features/premium/test/fixtures';
import { achievements, stubProgression } from '@/features/progression/test/fixtures';
import { createTestClient, stubPhone } from '@/features/solving/test/fixtures';

import { TopBarEnd } from '@/shared/ui';

import { AppLayout } from './AppLayout';
import type { PageFrame } from './pageFrame';

describe('AppLayout', () => {
  let logout: ReturnType<typeof vi.fn<() => Promise<void>>>;

  beforeEach(() => {
    setAuthState('authenticated');
    logout = vi.fn<() => Promise<void>>(async () => setAuthState('anonymous'));
    useAuthStore.setState({ logout });
    stubProgression(
      () => jsonResponse(200, achievements({ FIRST_SOLVE: '2026-12-01T10:00:00Z' })),
      { coins: 20, items: [] },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  function renderLayout(path = '/') {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: <AppLayout />,
          children: [
            { index: true, element: <p>Page</p> },
            { path: 'account', element: <p>Account page</p> },
            {
              path: 'courses/:courseId/lesson',
              element: (
                <>
                  <p>Lesson page</p>
                  <TopBarEnd>3 of 9</TopBarEnd>
                </>
              ),
              handle: {
                back: { label: 'Course', to: ({ courseId }) => `/courses/${courseId}` },
                tabBar: false,
              } satisfies PageFrame,
            },
          ],
        },
        { path: '/login', element: <p>Sign-in page</p> },
      ],
      { initialEntries: [path] },
    );
    render(
      <QueryClientProvider client={createTestClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    return router;
  }

  const destinations = () =>
    within(screen.getByRole('navigation', { name: 'Main' }))
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]);

  async function openMenu() {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Account menu/ }));
    return user;
  }

  it('leads to Premium only where it can be bought', async () => {
    renderLayout();
    await openMenu();
    expect(await screen.findByRole('link', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Premium' })).not.toBeInTheDocument();
    cleanup();

    stubApi(premiumAnswers(null));
    renderLayout();
    await openMenu();
    expect(await screen.findByRole('link', { name: 'Premium' })).toHaveAttribute(
      'href',
      '/premium',
    );
  });

  it('explains on an iPhone how the app is installed, because only the user can do it', async () => {
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
    renderLayout();
    const user = await openMenu();

    await user.click(screen.getByRole('button', { name: 'Install the app' }));

    expect(screen.getByRole('dialog', { name: 'Install the app' })).toHaveTextContent(
      'Add to Home Screen',
    );
    cleanup();

    Reflect.deleteProperty(navigator, 'standalone');
    renderLayout();
    await openMenu();
    expect(screen.queryByRole('button', { name: 'Install the app' })).not.toBeInTheDocument();
  });

  it('shows the logo, the destinations, the account and the page', () => {
    renderLayout('/account');

    expect(screen.getByRole('link', { name: 'Cubiland' })).toHaveAttribute('href', '/');
    expect(destinations()).toEqual([
      ['Learn', '/courses'],
      ['Algorithms', '/algorithms'],
      ['Practice', '/practice'],
      ['Timer', '/timer'],
      ['Statistics', '/statistics'],
      ['Community', '/community'],
    ]);
    expect(screen.getByRole('button', { name: /^Account menu/ })).toHaveTextContent('Speedy Cuber');
    expect(screen.getByText('Account page')).toBeInTheDocument();
  });

  it('has the timer before the practice in the tab bar of a phone', () => {
    stubPhone();
    renderLayout('/account');

    expect(destinations().map(([label]) => label)).toEqual([
      'Learn',
      'Algorithms',
      'Timer',
      'Practice',
      'Statistics',
    ]);
  });

  it('offers visitors to sign in and to create an account, and to come back', async () => {
    setAuthState('anonymous');
    const router = renderLayout('/?board=ao5');

    expect(screen.queryByRole('button', { name: /^Account menu/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/register',
    );
    await userEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    expect(screen.getByText('Sign-in page')).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: '/?board=ao5' });
  });

  it('gives a page a way back and a place at the end of the top bar', () => {
    renderLayout('/courses/beginner/lesson');

    expect(screen.getByRole('link', { name: 'Course' })).toHaveAttribute(
      'href',
      '/courses/beginner',
    );
    expect(within(screen.getByRole('banner')).getByText('3 of 9')).toBeInTheDocument();
    expect(screen.getByText('Lesson page')).toBeInTheDocument();
  });

  it.each([true, false])(
    'leads to the admin panel if the user may open it: %s',
    async (isAdmin) => {
      const answerRest = fetch;
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>((input, init) =>
          String(input).endsWith('/auth/account')
            ? Promise.resolve(jsonResponse(200, { is_admin: isAdmin }))
            : answerRest(input, init),
        ),
      );
      renderLayout();
      await openMenu();

      await screen.findByText(/20 coins/);
      const link = screen.queryByRole('link', { name: 'Admin panel' });
      if (isAdmin) expect(link).toHaveAttribute('href', '/admin');
      else expect(link).not.toBeInTheDocument();
    },
  );

  it('closes the account menu on Escape and on a click outside', async () => {
    renderLayout();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();

    const user = await openMenu();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Account menu/ })).toHaveFocus();

    await openMenu();
    await user.click(screen.getByText('Page'));
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('says how many stars and coins the user has, and leads to the profile', async () => {
    renderLayout();
    await openMenu();

    expect(await screen.findByText('10 stars, 20 coins')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/profile');
  });

  it('shows the username while the stars cannot be loaded', async () => {
    stubPhone();
    stubProgression(() => jsonResponse(500, {}));
    renderLayout();
    await openMenu();

    expect(await screen.findByText('speedy')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Profile and achievements' })).toBeInTheDocument();
  });

  it('leads users to the shop, and on a phone from the menu', async () => {
    renderLayout();
    expect(screen.getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '/shop');
    cleanup();

    setAuthState('anonymous');
    renderLayout();
    expect(screen.queryByRole('link', { name: 'Shop' })).not.toBeInTheDocument();
  });

  it('leads to the account and closes the menu', async () => {
    renderLayout();

    const user = await openMenu();
    await user.click(screen.getByRole('link', { name: 'Account' }));

    expect(screen.getByText('Account page')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('signs out and goes to the sign-in page', async () => {
    renderLayout();

    const user = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
  });

  it('shows progress while signing out and ignores further clicks', async () => {
    logout.mockReturnValue(new Promise(() => {}));
    renderLayout();

    const user = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    const button = screen.getByRole('button', { name: 'Signing out' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});
