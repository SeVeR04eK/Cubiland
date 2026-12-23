import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { setAuthState } from '@/features/identity/test/fixtures';
import { useFocusMode } from '@/shared/lib/focusMode';

import { AppLayout } from './AppLayout';

describe('AppLayout', () => {
  let logout: ReturnType<typeof vi.fn<() => Promise<void>>>;

  beforeEach(() => {
    setAuthState('authenticated');
    logout = vi.fn<() => Promise<void>>(async () => setAuthState('anonymous'));
    useAuthStore.setState({ logout });
  });

  function renderLayout() {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: <AppLayout />,
          children: [
            { index: true, element: <p>Page</p> },
            { path: 'account', element: <p>Account page</p> },
          ],
        },
        { path: '/login', element: <p>Sign-in page</p> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
  }

  async function openMenu() {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    return user;
  }

  it('shows the header, the navigation, the account and the page', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: 'Cubiland' })).toHaveAttribute('href', '/');
    const nav = screen.getByRole('navigation', { name: 'Workspace' });
    const overview = screen.getByRole('link', { name: 'Overview' });
    expect(nav).toContainElement(overview);
    expect(overview).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Speedy Cuber')).toBeInTheDocument();
    expect(screen.getByText('Page')).toBeInTheDocument();
  });

  it('opens the collapsed navigation and closes it once a page is chosen', async () => {
    const user = userEvent.setup();
    renderLayout();

    const toggle = screen.getByRole('button', { name: 'Open navigation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Close navigation' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('link', { name: 'Overview' }));

    expect(screen.getByRole('button', { name: 'Open navigation' })).toBeInTheDocument();
  });

  it('hides the navigation in focus mode, without loading the page again', () => {
    renderLayout();
    const page = screen.getByText('Page');

    act(() => useFocusMode.setState({ active: true }));
    expect(screen.getByText('Focus mode')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Workspace' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open navigation' })).not.toBeInTheDocument();
    expect(screen.getByText('Page')).toBe(page);

    act(() => useFocusMode.setState({ active: false }));
    expect(screen.getByRole('navigation', { name: 'Workspace' })).toBeInTheDocument();
    expect(screen.getByText('Page')).toBe(page);
  });

  it('closes the account menu on Escape and on a click outside', async () => {
    renderLayout();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();

    const user = await openMenu();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Account menu' })).toHaveFocus();

    await openMenu();
    await user.click(screen.getByText('Page'));
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('leads to the account details and closes the menu', async () => {
    renderLayout();

    const user = await openMenu();
    await user.click(screen.getByRole('link', { name: 'Account details' }));

    expect(screen.getByText('Account page')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Account details' })).not.toBeInTheDocument();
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

    const button = screen.getByRole('button', { name: 'Signing out…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});
