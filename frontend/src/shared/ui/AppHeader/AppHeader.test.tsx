import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { AppHeader, HeaderLink } from './AppHeader';

describe('AppHeader', () => {
  it('links the logo and wordmark home and shows its actions', () => {
    render(
      <MemoryRouter>
        <AppHeader>
          <HeaderLink to="/login">Sign in</HeaderLink>
        </AppHeader>
      </MemoryRouter>,
    );

    const brand = screen.getByRole('link', { name: 'Cubiland' });
    expect(brand).toHaveAttribute('href', '/');
    // The logo is decorative: the wordmark names the link.
    expect(brand.querySelector('img')).toHaveAttribute('alt', '');
    expect(screen.getByRole('banner')).toContainElement(
      screen.getByRole('link', { name: 'Sign in' }),
    );
  });
});
