import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import type { Friendship } from '../api/friendApi';
import { FriendshipStatus } from './FriendshipStatus';

const MARTA = { username: 'marta', display_name: 'Marta', avatar_media_id: null };

/** The same answer to all requests, whatever they change. */
function renderStatus(friendship: Friendship, is_public = true) {
  setAuthState('authenticated', { ...testUser, is_public });
  const api = stubApi({ '/friends/marta': { status: 200, body: { friendship } } });
  render(
    <QueryClientProvider client={createTestClient()}>
      <FriendshipStatus person={MARTA} />
    </QueryClientProvider>,
  );
  return api;
}

describe('FriendshipStatus', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks someone', async () => {
    const { requests } = renderStatus('NONE');

    await userEvent.click(await screen.findByRole('button', { name: 'Add as friend' }));

    await waitFor(() => expect(requests).toContain('PUT /friends/marta'));
    expect(screen.queryByText(/although it is private/)).not.toBeInTheDocument();
  });

  it('says that asking shows a private profile', async () => {
    renderStatus('NONE', false);

    expect(
      await screen.findByText('Marta then sees your profile, although it is private.'),
    ).toBeInTheDocument();
  });

  it('takes a request back', async () => {
    const { requests } = renderStatus('ASKED');

    expect(await screen.findByText('You have asked Marta to be your friend.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Take it back' }));

    await waitFor(() => expect(requests).toContain('DELETE /friends/marta'));
  });

  it('answers a request', async () => {
    const { requests } = renderStatus('ASKS_YOU');

    expect(await screen.findByRole('button', { name: 'Refuse' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(requests).toContain('PUT /friends/marta'));
  });

  it('ends a friendship only after a question', async () => {
    const { requests } = renderStatus('FRIENDS');

    await userEvent.click(await screen.findByRole('button', { name: 'End the friendship' }));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Stay friends' }));
    expect(requests).not.toContain('DELETE /friends/marta');

    await userEvent.click(screen.getByRole('button', { name: 'End the friendship' }));
    await userEvent.click(dialog.getByRole('button', { name: 'End the friendship' }));

    await waitFor(() => expect(requests).toContain('DELETE /friends/marta'));
  });
});
