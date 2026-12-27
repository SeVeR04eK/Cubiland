import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '../test/fixtures';
import { RequireAdmin } from './RequireAdmin';

const account = (is_admin: boolean) =>
  jsonResponse(200, {
    email: 'me@example.com',
    password_changed_at: null,
    has_password: true,
    google_email: null,
    pending_email: null,
    is_admin,
  });

function renderPanel() {
  const router = createMemoryRouter(
    [
      {
        path: '/admin',
        element: <RequireAdmin fallback={<p>No such page</p>} />,
        children: [{ index: true, element: <p>The panel</p> }],
      },
    ],
    { initialEntries: ['/admin'] },
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('RequireAdmin', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    setAuthState('authenticated');
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('opens the page for an administrator', async () => {
    fetchMock.mockResolvedValue(account(true));
    renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent('Loading the page');
    expect(await screen.findByText('The panel')).toBeInTheDocument();
  });

  it('shows others that there is no such page', async () => {
    fetchMock.mockResolvedValue(account(false));
    renderPanel();
    expect(await screen.findByText('No such page')).toBeInTheDocument();
  });

  it('does not take a failure for an answer', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    renderPanel();
    fetchMock.mockResolvedValue(account(true));
    await userEvent.click(await screen.findByRole('button', { name: 'Load it again' }));
    expect(await screen.findByText('The panel')).toBeInTheDocument();
  });
});
