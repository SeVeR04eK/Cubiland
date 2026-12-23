import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';

import { AccountPage } from './AccountPage';

function renderAccount() {
  const element = (
    <QueryClientProvider client={new QueryClient()}>
      <AccountPage />
    </QueryClientProvider>
  );
  renderRoutes([{ path: '/account', element }], '/account');
}

describe('AccountPage', () => {
  beforeEach(() => stubApi({}, { opened: ['notation'] }));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the profile and links to editing, settings and progress', () => {
    setAuthState('authenticated', { ...testUser, bio: 'CFOP, mostly 3×3×3.' });
    renderAccount();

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
    renderAccount();

    expect(screen.getByText('You have not written a bio yet.')).toBeInTheDocument();
  });

  it('shows the lesson history as the activity', async () => {
    setAuthState('authenticated');
    renderAccount();

    const history = await screen.findByRole('table', { name: 'Lesson history' });
    expect(within(history).getByRole('row', { name: /Notation.*Started/ })).toBeInTheDocument();
  });
});
