import { QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import { StopRemindersPage } from './StopRemindersPage';

const STOP = 'POST /learning/reminder/stop';

function renderPage(address = '/stop-reminders?code=c0de') {
  const element = (
    <QueryClientProvider client={createTestClient()}>
      <StopRemindersPage />
    </QueryClientProvider>
  );
  return renderRoutes(
    [
      { path: '/stop-reminders', element },
      { path: '/account', element: <p>Account page</p> },
    ],
    address,
  );
}

const stop = () => userEvent.click(screen.getByRole('button', { name: 'Stop the reminders' }));

describe('StopRemindersPage', () => {
  beforeEach(() => setAuthState('anonymous'));
  afterEach(() => vi.unstubAllGlobals());

  it('stops them when the reader says so, also without an account', async () => {
    const { requests } = stubApi({ [STOP]: { status: 204 } });
    renderPage();
    // A mail program that only opens the link stops nothing.
    expect(requests).not.toContain(STOP);

    await stop();

    expect(await screen.findByRole('heading', { name: 'The reminders are off' })).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/learning/reminder/stop?code=c0de'),
      expect.anything(),
    );
  });

  it.each([404, 422])('says that a link stops nothing any more (%i)', async (status) => {
    stubApi({ [STOP]: { status } });
    renderPage();
    await stop();

    expect(await screen.findByRole('heading', { name: 'This link stops nothing' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to your account' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it('can be tried again if it fails', async () => {
    const { answers } = stubApi({ [STOP]: 'network-error' });
    renderPage();
    await stop();
    expect(await screen.findAllByText('The reminders were not stopped')).not.toHaveLength(0);

    answers[STOP] = { status: 204 };
    await stop();

    expect(await screen.findByRole('heading', { name: 'The reminders are off' })).toBeVisible();
  });

  it('leads to the account page without a code', async () => {
    stubApi();
    renderPage('/stop-reminders');

    expect(await screen.findByText('Account page')).toBeInTheDocument();
  });
});
