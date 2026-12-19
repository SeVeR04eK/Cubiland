import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import { AppHeader, HeaderButton, HeaderLink, HeaderSeparator } from './AppHeader';

function renderHeader(path = '/login') {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <AppHeader>
            <HeaderLink to="/login">Sign in</HeaderLink>
            <HeaderSeparator />
            <HeaderButton>Sign out</HeaderButton>
          </AppHeader>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
}

describe('AppHeader', () => {
  it('links the logo and wordmark home', () => {
    renderHeader();

    const brand = screen.getByRole('link', { name: 'Cubiland' });
    expect(brand).toHaveAttribute('href', '/');
    // The logo is decorative: the wordmark names the link.
    expect(brand.querySelector('img')).toHaveAttribute('alt', '');
  });

  it('renders its actions in a labelled navigation landmark', () => {
    renderHeader();

    const nav = screen.getByRole('navigation', { name: 'Account' });
    expect(nav).toContainElement(screen.getByRole('link', { name: 'Sign in' }));
    expect(nav).toContainElement(screen.getByRole('button', { name: 'Sign out' }));
  });

  it('marks the link to the current page', () => {
    renderHeader('/login');

    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('aria-current', 'page');
  });
});
