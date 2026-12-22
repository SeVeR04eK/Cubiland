import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { jsonResponse, setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';

import { EditProfilePage } from './EditProfilePage';

const routes = [
  { path: '/account/edit', element: <EditProfilePage /> },
  { path: '/account', element: <p>Account</p> },
];

describe('EditProfilePage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    setAuthState('authenticated', { ...testUser, bio: 'Old bio' });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  const save = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  async function replace(label: string, value: string) {
    await userEvent.clear(screen.getByLabelText(label));
    if (value) await userEvent.type(screen.getByLabelText(label), value);
  }

  it('starts from the current profile with nothing to save', () => {
    renderRoutes(routes, '/account/edit');

    expect(screen.getByLabelText('Username')).toHaveValue('speedy');
    expect(screen.getByLabelText('Display username')).toHaveValue('Speedy Cuber');
    expect(screen.getByLabelText('Bio')).toHaveValue('Old bio');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('sends only what changed and shows the new profile across the app', async () => {
    const updated = { ...testUser, display_name: 'Fast Cuber', bio: null };
    fetchMock.mockResolvedValue(jsonResponse(200, updated));
    renderRoutes(routes, '/account/edit');

    await replace('Display username', '  Fast Cuber ');
    await replace('Bio', '');
    await save();

    expect(await screen.findByText('Account')).toBeInTheDocument();
    expect(screen.getByText('Your profile changes have been saved.')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/users/me');
    expect(init?.method).toBe('PATCH');
    expect(init?.body).toBe('{"display_name":"Fast Cuber","bio":null}');
    expect(useAuthStore.getState().user).toEqual(updated);
  });

  it('checks the fields before calling the API', async () => {
    renderRoutes(routes, '/account/edit');

    await replace('Username', 'a b');
    await replace('Display username', '');
    await save();

    expect(screen.getByText('Use 3 to 30 letters, digits or underscores.')).toBeInTheDocument();
    expect(screen.getByText('Enter a display username.')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('names a taken username at its field and keeps the form', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409));
    renderRoutes(routes, '/account/edit');

    await replace('Username', 'taken');
    await save();

    expect(await screen.findByText('This username is already taken.')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveValue('taken');
    expect(screen.getByLabelText('Username')).toHaveFocus();
  });

  it('reports a failure and returns to the form with the changes kept', async () => {
    fetchMock.mockResolvedValue(jsonResponse(503));
    renderRoutes(routes, '/account/edit');

    await replace('Bio', 'New bio');
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent('Your changes were not saved.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(screen.getByLabelText('Bio')).toHaveValue('New bio');
  });
});
