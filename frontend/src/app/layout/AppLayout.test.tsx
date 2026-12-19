import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { setAuthState } from '@/features/identity/test/fixtures';

import { AppLayout } from './AppLayout';

describe('AppLayout', () => {
  let logout: ReturnType<typeof vi.fn<() => Promise<void>>>;

  beforeEach(() => {
    setAuthState('authenticated');
    logout = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    useAuthStore.setState({ logout });
  });

  function renderLayout() {
    const router = createMemoryRouter(
      [
        { path: '/', element: <AppLayout />, children: [{ index: true, element: <p>Page</p> }] },
        { path: '/login', element: <p>Sign-in page</p> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
  }

  it('shows the brand, the signed-in user and the page', () => {
    renderLayout();

    expect(screen.getByRole('link', { name: 'Cubiland' })).toHaveAttribute('href', '/');
    expect(screen.getByText('Speedy Cuber')).toBeInTheDocument();
    expect(screen.getByText('@speedy')).toBeInTheDocument();
    expect(screen.getByText('Page')).toBeInTheDocument();
  });

  it('signs out and goes to the sign-in page', async () => {
    renderLayout();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
  });

  it('shows progress while signing out', async () => {
    logout.mockReturnValue(new Promise(() => {}));
    renderLayout();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(screen.getByRole('button', { name: 'Signing out…' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });
});
