import { QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import type { RankedPerson } from '../api/leaderboardApi';
import { LeaderboardPage } from './LeaderboardPage';

const ranked = (place: number, name: string, value: number): RankedPerson => ({
  place,
  value,
  person: { username: name.toLowerCase(), display_name: name, avatar_media_id: null },
});
const board = (...items: RankedPerson[]) => ({ status: 200, body: { items } });
const ownPlace = (place: number | null, value: number | null, is_visible = true) => ({
  status: 200,
  body: { place, value, is_visible },
});

function renderBoard(answers: Parameters<typeof stubApi>[0], search = '') {
  const api = stubApi(answers);
  const router = renderRoutes(
    [
      {
        path: '/community',
        element: (
          <QueryClientProvider client={createTestClient()}>
            <LeaderboardPage />
          </QueryClientProvider>
        ),
      },
    ],
    `/community${search}`,
  );
  return { ...api, router };
}

const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent);

describe('LeaderboardPage', () => {
  beforeEach(() => setAuthState('anonymous'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows visitors who is the fastest', async () => {
    const { requests } = renderBoard({
      '/leaderboards/SINGLE': board(
        ranked(1, 'Marta', 7_340),
        ranked(1, 'Jonas', 7_340),
        ranked(3, 'Aiko', 61_000),
      ),
    });

    expect(await screen.findByRole('link', { name: 'Marta' })).toHaveAttribute(
      'href',
      '/people/marta',
    );
    expect(rows()).toEqual(['1Marta@marta7.34', '1Jonas@jonas7.34', '3Aiko@aiko1:01.00']);
    expect(screen.getByRole('link', { name: 'Create an account' })).toBeInTheDocument();
    expect(requests).not.toContain('GET /leaderboards/SINGLE/me');
  });

  it('changes the board, and keeps it in the address', async () => {
    const { router } = renderBoard({
      '/leaderboards/SINGLE': board(ranked(1, 'Marta', 7_340)),
      '/leaderboards/STARS': board(ranked(1, 'Aiko', 1), ranked(2, 'Jonas', 1)),
    });
    await screen.findByRole('link', { name: 'Marta' });

    await userEvent.click(screen.getByRole('button', { name: 'Stars' }));

    const first = within((await screen.findByRole('link', { name: 'Aiko' })).closest('li')!);
    expect(first.getByText('1 star')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?board=stars');
    expect(screen.getByRole('button', { name: 'Stars' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Single' }));
    expect(await screen.findByRole('link', { name: 'Marta' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('shows users their own place', async () => {
    setAuthState('authenticated');
    const { requests } = renderBoard(
      {
        '/leaderboards/AO5/me': ownPlace(112, 15_200),
        '/leaderboards/AO5': board(ranked(1, 'Marta', 7_340), ranked(112, 'Speedy', 15_200)),
      },
      '?board=ao5',
    );

    expect((await screen.findByText('112th')).parentElement).toHaveTextContent(
      'You are 112th with 15.20.',
    );
    expect(await screen.findByText('@speedy, you')).toBeInTheDocument();
    // The board has to know the latest solves of the user.
    expect(requests.indexOf('GET /leaderboards/AO5/me')).toBeLessThan(
      requests.indexOf('GET /leaderboards/AO5'),
    );
  });

  it.each([
    [ownPlace(null, null), 'Save a solve to get a place.'],
    [ownPlace(null, null, false), /^You are not ranked, because others do not see your profile/],
  ])('says why a user has no place', async (answer, text) => {
    setAuthState('authenticated');
    renderBoard({ '/leaderboards/SINGLE/me': answer, '/leaderboards/SINGLE': board() });

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(await screen.findByText('Nobody has a place here yet.')).toBeInTheDocument();
  });

  it('loads the board again after a failure', async () => {
    const { answers } = renderBoard({ '/leaderboards/SINGLE': 'network-error' });
    expect(
      await screen.findByRole('heading', { name: 'The leaderboard did not load' }),
    ).toBeInTheDocument();

    answers['/leaderboards/SINGLE'] = board(ranked(1, 'Marta', 7_340));
    await userEvent.click(screen.getByRole('button', { name: 'Load it again' }));

    expect(await screen.findByRole('link', { name: 'Marta' })).toBeInTheDocument();
  });
});
