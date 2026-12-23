import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';

import { AccountPage } from './AccountPage';

const routes = [{ path: '/account', element: <AccountPage /> }];

describe('AccountPage', () => {
  it('shows the profile and links to editing, settings and progress', () => {
    setAuthState('authenticated', { ...testUser, bio: 'CFOP, mostly 3×3×3.' });
    renderRoutes(routes, '/account');

    expect(screen.getByRole('heading', { level: 1, name: 'Account details' })).toBeInTheDocument();
    expect(screen.getByText('speedy')).toBeInTheDocument();
    expect(screen.getByText('Speedy Cuber')).toBeInTheDocument();
    expect(screen.getByText('CFOP, mostly 3×3×3.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute(
      'href',
      '/account/edit',
    );
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('link', { name: 'Learning progress' })).toHaveAttribute(
      'href',
      '/courses/progress',
    );
  });

  it('says when there is no bio', () => {
    setAuthState('authenticated');
    renderRoutes(routes, '/account');

    expect(screen.getByText('You have not written a bio yet.')).toBeInTheDocument();
  });
});
