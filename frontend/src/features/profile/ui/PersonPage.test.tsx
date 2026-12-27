import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { QueryClientProvider } from '@tanstack/react-query';

import type { PublicProfile } from '../api/peopleApi';
import { PersonPage } from './PersonPage';

const MARTA: PublicProfile = {
  username: 'marta',
  display_name: 'Marta Lindqvist',
  avatar_media_id: null,
  bio: 'CFOP',
  created_at: '2026-11-16T12:00:00Z',
  solve_count: 1037,
  best_times: [
    { metric: 'SINGLE', time_ms: 21_000 },
    { metric: 'AO5', time_ms: 82_740 },
  ],
  stars: 10,
  level: 1,
  achievements: [{ achievement: 'FIRST_SOLVE', earned_at: '2025-11-16T12:00:00Z' }],
};

function renderPerson(username: string, answers: Parameters<typeof stubApi>[0]) {
  const api = stubApi(answers);
  renderRoutes(
    [
      {
        path: '/people/:username',
        element: (
          <QueryClientProvider client={createTestClient()}>
            <PersonPage />
          </QueryClientProvider>
        ),
      },
    ],
    `/people/${username}`,
  );
  return api;
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('PersonPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows visitors what the user shows', async () => {
    setAuthState('anonymous');
    renderPerson('marta', { '/people/marta': { status: 200, body: MARTA } });

    expect(await heading('Marta Lindqvist')).toBeInTheDocument();
    expect(screen.getByText('CFOP')).toBeInTheDocument();
    expect(screen.getByText('1,037')).toBeInTheDocument();
    expect(screen.getByText('1, with 10 stars')).toBeInTheDocument();
    const times = within(screen.getByRole('region', { name: 'Best times' }));
    expect(times.getAllByRole('definition').map((time) => time.textContent)).toEqual([
      '21.00',
      '1:22.74',
    ]);
    expect(screen.getByRole('heading', { name: 'First solve' })).toBeInTheDocument();
    expect(screen.getByText('16 Nov 2025')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Report this profile' })).not.toBeInTheDocument();
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  });

  it('says when there is nothing to show yet', async () => {
    setAuthState('anonymous');
    const body = { ...MARTA, best_times: [], achievements: [] };
    renderPerson('marta', { '/people/marta': { status: 200, body } });

    expect(await screen.findByText('No time yet.')).toBeInTheDocument();
    expect(screen.getByText(/^No pattern yet/)).toBeInTheDocument();
  });

  it('does not tell a private profile from one that does not exist', async () => {
    setAuthState('anonymous');
    renderPerson('marta', {});

    expect(await heading('There is no such profile')).toBeInTheDocument();
  });

  it('loads the profile again after a failure', async () => {
    setAuthState('anonymous');
    const { answers } = renderPerson('marta', { '/people/marta': 'network-error' });
    expect(await heading('The profile did not load')).toBeInTheDocument();

    answers['/people/marta'] = { status: 200, body: MARTA };
    await userEvent.click(screen.getByRole('button', { name: 'Load it again' }));

    expect(await heading('Marta Lindqvist')).toBeInTheDocument();
  });

  it.each([
    ['private', { is_public: false, is_hidden: false }, /^Only you and your friends see/],
    ['hidden', { is_public: true, is_hidden: true }, /^Only you see .* hidden it/],
    ['public', { is_public: true, is_hidden: false }, undefined],
  ])('shows users their own %s profile', async (_, visibility, notice) => {
    setAuthState('authenticated', { ...testUser, ...visibility });
    const body = { ...MARTA, username: 'speedy', display_name: 'Speedy Cuber' };
    renderPerson('Speedy', { '/people/me': { status: 200, body } });

    expect(await heading('Speedy Cuber')).toBeInTheDocument();
    const notices = screen.queryAllByText(/^Only you/).map((element) => element.textContent);
    expect(notices).toEqual(notice ? [expect.stringMatching(notice)] : []);
    expect(screen.queryByRole('button', { name: 'Report this profile' })).not.toBeInTheDocument();
  });

  it('shows how the user and the other one stand to each other', async () => {
    setAuthState('authenticated');
    const { answers } = renderPerson('marta', {
      '/people/marta': { status: 200, body: MARTA },
      '/friends/marta': { status: 200, body: { friendship: 'FRIENDS' } },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'End the friendship' }));

    // It was private, and is now closed to the user.
    answers['/people/marta'] = { status: 404 };
    answers['/friends/marta'] = { status: 204 };
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'End the friendship' }),
    );

    expect(await heading('There is no such profile')).toBeInTheDocument();
  });

  it('sends a report with a reason', async () => {
    setAuthState('authenticated');
    const { answers, requests } = renderPerson('marta', {
      '/people/marta': { status: 200, body: MARTA },
      '/people/marta/report': 'network-error',
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Report this profile' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Report Marta Lindqvist' }));
    const text = dialog.getByRole('textbox', { name: 'What is wrong with the profile?' });
    const send = dialog.getByRole('button', { name: 'Send report' });

    await userEvent.type(text, ' ');
    await userEvent.click(send);
    expect(text).toHaveFocus();
    expect(text).toHaveAccessibleDescription('Say what is wrong.');
    expect(requests).not.toContain('POST /people/marta/report');

    await userEvent.type(text, 'An advert');
    await userEvent.click(send);
    expect(await dialog.findByText(/^The report was not sent/)).toBeInTheDocument();
    expect(text).toHaveValue(' An advert');

    answers['/people/marta/report'] = { status: 204 };
    await userEvent.click(send);
    expect(await screen.findByText('Report sent')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
