import { QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import type { Friend, FriendOverview } from '../api/friendApi';
import { CommunityLayout } from './CommunityLayout';
import { FriendsPage } from './FriendsPage';

const person = (name: string) => ({
  username: name.toLowerCase(),
  display_name: name,
  avatar_media_id: null,
});
const friend = (name: string, bests: Friend['bests'] = {}): Friend => ({
  person: person(name),
  bests,
});
const USER: Friend = {
  person: { ...person('Speedy'), username: testUser.username },
  bests: { SINGLE: 9_000, STARS: 40 },
};
const overview = (changes: Partial<FriendOverview> = {}): FriendOverview => ({
  user: USER,
  friends: [friend('Marta', { SINGLE: 8_500 }), friend('Aiko')],
  requests: [],
  asked: [],
  link_code: 'secret',
  ...changes,
});

function renderFriends(body = overview(), answers: Parameters<typeof stubApi>[0] = {}) {
  const api = stubApi({
    '/friends': { status: 200, body },
    '/friend-requests': { status: 200, body: { count: body.requests.length } },
    ...answers,
  });
  renderRoutes(
    [
      {
        path: '/community',
        element: (
          <QueryClientProvider client={createTestClient()}>
            <CommunityLayout />
          </QueryClientProvider>
        ),
        children: [{ path: 'friends', element: <FriendsPage /> }],
      },
    ],
    '/community/friends',
  );
  return api;
}

const rows = async () => {
  await screen.findByText('@speedy, you');
  return screen.getAllByRole('listitem').map((row) => row.textContent);
};

describe('FriendsPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('compares the user with their friends', async () => {
    renderFriends();

    expect(await rows()).toEqual([
      '1Marta@marta8.50',
      '2Speedy@speedy, you9.00',
      'Aiko@aikoNo time',
    ]);
    expect(screen.getByRole('link', { name: 'Friends' })).toHaveAttribute('aria-current', 'page');

    await userEvent.click(screen.getByRole('button', { name: 'Stars' }));

    expect((await rows())[0]).toContain('Speedy');
    expect((await rows())[1]).toBe('Aiko@aikoNo star');
  });

  it('accepts and refuses requests', async () => {
    const { requests } = renderFriends(overview({ requests: [person('Jonas'), person('Priya')] }), {
      '/friends/jonas': { status: 200, body: { friendship: 'FRIENDS' } },
      '/friends/priya': { status: 204 },
    });

    expect(await screen.findByRole('link', { name: 'Friends, 2 requests' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Accept Jonas' }));
    expect((await screen.findAllByText('You and Jonas are friends'))[0]).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Refuse Priya' }));

    await waitFor(() => expect(requests).toContain('DELETE /friends/priya'));
    expect(requests).toContain('PUT /friends/jonas');
    // Each answer changes the list and the number beside the tab.
    await waitFor(() => {
      expect(requests.filter((request) => request === 'GET /friends').length).toBe(3);
      expect(requests.filter((request) => request === 'GET /friend-requests').length).toBe(3);
    });
  });

  it('takes a request back', async () => {
    const { requests } = renderFriends(overview({ asked: [person('Jonas')] }), {
      '/friends/jonas': { status: 204 },
    });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Take back the request to Jonas' }),
    );

    await waitFor(() => expect(requests).toContain('DELETE /friends/jonas'));
  });

  it('explains how to get friends without any', async () => {
    renderFriends(overview({ friends: [] }));

    expect(await screen.findByText(/You have no friends here yet/)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Ranked by' })).not.toBeInTheDocument();
  });

  it('copies the link', async () => {
    const user = userEvent.setup();
    renderFriends();

    await user.click(await screen.findByRole('button', { name: 'Copy your link' }));

    expect(await navigator.clipboard.readText()).toBe(
      `${window.location.origin}/friends?code=secret`,
    );
    expect((await screen.findAllByText('Link copied'))[0]).toBeInTheDocument();
  });

  it('hands the link to another app where that is possible', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { share }));
    renderFriends();

    await userEvent.click(await screen.findByRole('button', { name: 'Send your link' }));

    expect(share).toHaveBeenCalledWith({ url: `${window.location.origin}/friends?code=secret` });
  });

  it('replaces the link', async () => {
    const { requests } = renderFriends(undefined, {
      '/friend-links': { status: 200, body: { link_code: 'new' } },
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Replace it with a new one' }));

    expect((await screen.findAllByText('You have a new link'))[0]).toBeInTheDocument();
    expect(requests).toContain('POST /friend-links');
  });

  it('says why a request could not be accepted', async () => {
    renderFriends(overview({ requests: [person('Jonas')] }), {
      '/friends/jonas': { status: 409 },
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Accept Jonas' }));

    expect((await screen.findAllByText(/One of you has 200 friends/))[0]).toBeInTheDocument();
  });

  it('can be loaded again after a failure', async () => {
    renderFriends(undefined, { '/friends': 'network-error' });

    const page = within(await screen.findByRole('main'));

    expect(
      await page.findByRole('heading', { name: 'Your friends did not load' }),
    ).toBeInTheDocument();
    expect(page.getByRole('button', { name: 'Load them again' })).toBeInTheDocument();
  });
});
