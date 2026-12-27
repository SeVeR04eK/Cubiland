import { QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import { InvitationPage } from './InvitationPage';

const MARTA = { username: 'marta', display_name: 'Marta', avatar_media_id: null };

function renderInvitation(answers: Parameters<typeof stubApi>[0], search = '?code=secret') {
  const api = stubApi(answers);
  const router = renderRoutes(
    [
      {
        path: '/friends',
        element: (
          <QueryClientProvider client={createTestClient()}>
            <InvitationPage />
          </QueryClientProvider>
        ),
      },
      { path: '*', element: null },
    ],
    `/friends${search}`,
  );
  return { ...api, router };
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('InvitationPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('makes both friends when the user agrees', async () => {
    setAuthState('authenticated');
    const { requests, router } = renderInvitation({
      '/friend-links/open': { status: 200, body: MARTA },
      '/friend-links/accept': { status: 200, body: MARTA },
    });

    expect(await heading('Marta asks you to be friends')).toBeInTheDocument();
    expect(requests).not.toContain('POST /friend-links/accept');
    await userEvent.click(screen.getByRole('button', { name: 'Become friends' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/community/friends'));
    expect(requests).toContain('POST /friend-links/accept');
  });

  it('brings visitors back after they have signed in', async () => {
    setAuthState('anonymous');
    const { router } = renderInvitation({ '/friend-links/open': { status: 200, body: MARTA } });

    await heading('Marta asks you to be friends');
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
    await userEvent.click(screen.getByRole('link', { name: 'Sign in' }));

    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({ from: '/friends?code=secret' });
  });

  it('tells users that they have opened their own link', async () => {
    setAuthState('authenticated');
    renderInvitation({
      '/friend-links/open': { status: 200, body: { ...MARTA, username: testUser.username } },
    });

    expect(await heading('This is your own link')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Become friends' })).not.toBeInTheDocument();
  });

  // The second one is longer than a code can be.
  it.each([404, 422])('says that a link no longer works (%i)', async (status) => {
    setAuthState('anonymous');
    renderInvitation({ '/friend-links/open': { status } });

    expect(await heading('This link no longer works')).toBeInTheDocument();
  });

  it('can be loaded again after a failure', async () => {
    setAuthState('anonymous');
    renderInvitation({ '/friend-links/open': 'network-error' });

    expect(await heading('The invitation did not load')).toBeInTheDocument();
  });

  it('leads to the friends without a code', async () => {
    setAuthState('authenticated');
    const { router } = renderInvitation({}, '');

    await waitFor(() => expect(router.state.location.pathname).toBe('/community/friends'));
  });
});
