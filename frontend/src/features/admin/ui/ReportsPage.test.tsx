import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import type { ModeratedPerson } from '../api/moderationApi';
import { renderAdmin, stubAdminApi } from '../test/fixtures';

const MARTA: ModeratedPerson = {
  username: 'marta',
  display_name: 'Marta',
  avatar_media_id: null,
  bio: 'Buy my cubes',
  hidden_at: null,
};
const REPORT = {
  id: 'report-1',
  person: MARTA,
  text: 'An advert',
  message: null,
  reported_by: 'speedy',
  created_at: '2025-12-20T12:00:00Z',
};
const answerOf = (...items: unknown[]) => ({ status: 200, body: { items } });

describe('ReportsPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('hides a reported profile, and shows it again', async () => {
    const { answers, sent } = stubAdminApi({
      '/admin/reports': answerOf(REPORT),
      '/admin/people/hidden': answerOf(),
      'POST /admin/people/marta/hide': { status: 204 },
      'POST /admin/people/marta/unhide': { status: 204 },
    });
    renderAdmin('/admin/reports');

    expect(await screen.findByText('An advert')).toBeInTheDocument();
    expect(screen.getByText('Buy my cubes')).toBeInTheDocument();
    expect(screen.getByText('Reported by @speedy, 20 Dec 2025')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@marta' })).toHaveAttribute('href', '/people/marta');

    answers['/admin/reports'] = answerOf();
    answers['/admin/people/hidden'] = answerOf({ ...MARTA, hidden_at: '2025-12-21T12:00:00Z' });
    await userEvent.click(screen.getByRole('button', { name: 'Hide the profile of Marta' }));

    const hidden = within(await screen.findByRole('region', { name: 'Hidden profiles' }));
    expect(hidden.getByText('Hidden 21 Dec 2025')).toBeInTheDocument();
    expect(screen.getByText('Nobody has reported anything.')).toBeInTheDocument();
    // Nobody can open it now.
    expect(screen.queryByRole('link', { name: '@marta' })).not.toBeInTheDocument();

    answers['/admin/people/hidden'] = answerOf();
    await userEvent.click(hidden.getByRole('button', { name: 'Show the profile of Marta again' }));

    expect(await screen.findByText('The profile of Marta is no longer hidden')).toBeInTheDocument();
    expect(sent.map(({ request }) => request)).toEqual([
      'POST /admin/people/marta/hide',
      'POST /admin/people/marta/unhide',
    ]);
  });

  it('deletes a reported message', async () => {
    const message = { id: 'message-1', text: 'Buy my cubes at example.com' };
    const { answers, sent } = stubAdminApi({
      '/admin/reports': answerOf({ ...REPORT, message }, { ...REPORT, id: 'report-2' }),
      '/admin/people/hidden': answerOf(),
      'DELETE /admin/messages/message-1': { status: 204 },
    });
    renderAdmin('/admin/reports');

    expect(await screen.findByText('Buy my cubes at example.com')).toBeInTheDocument();
    answers['/admin/reports'] = answerOf({ ...REPORT, id: 'report-2' });
    // Only one of the two reports is about a message.
    await userEvent.click(screen.getByRole('button', { name: 'Delete the message of Marta' }));

    await waitFor(() =>
      expect(screen.queryByText('Buy my cubes at example.com')).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('button', { name: 'Dismiss the report about Marta' }),
    ).toBeInTheDocument();
    expect(sent).toEqual([{ request: 'DELETE /admin/messages/message-1' }]);
  });

  it('dismisses a report', async () => {
    const { answers, sent } = stubAdminApi({
      '/admin/reports': answerOf(REPORT),
      '/admin/people/hidden': answerOf(),
    });
    renderAdmin('/admin/reports');
    const dismiss = await screen.findByRole('button', { name: 'Dismiss the report about Marta' });

    await userEvent.click(dismiss);
    expect(await screen.findByText('Nothing was changed')).toBeInTheDocument();

    answers['DELETE /admin/reports/report-1'] = { status: 204 };
    answers['/admin/reports'] = answerOf();
    await userEvent.click(dismiss);

    expect(await screen.findByText('Nobody has reported anything.')).toBeInTheDocument();
    expect(sent).toHaveLength(2);
  });

  it('says when the reports do not load', async () => {
    stubAdminApi({});
    renderAdmin('/admin/reports');

    expect(
      await screen.findByRole('heading', { name: 'The reports did not load' }),
    ).toBeInTheDocument();
  });
});
