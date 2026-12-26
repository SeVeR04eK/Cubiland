import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { jsonResponse, setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { EditProfilePage } from './EditProfilePage';

const routes = [
  {
    path: '/account/edit',
    element: (
      <QueryClientProvider client={new QueryClient()}>
        <EditProfilePage />
      </QueryClientProvider>
    ),
  },
  { path: '/account', element: <p>Account</p> },
  { path: '/settings', element: <p>Settings</p> },
];

describe('EditProfilePage', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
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
    expect(screen.getByLabelText('Name')).toHaveValue('Speedy Cuber');
    expect(screen.getByLabelText('About you')).toHaveValue('Old bio');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('sends only what changed and shows the new profile across the app', async () => {
    const updated = { ...testUser, display_name: 'Fast Cuber', bio: null };
    fetchMock.mockResolvedValue(jsonResponse(200, updated));
    renderRoutes(routes, '/account/edit');

    await replace('Name', '  Fast Cuber ');
    await replace('About you', '');
    await save();

    expect(await screen.findByText('Account')).toBeInTheDocument();
    expect(screen.getByText('Profile saved')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/users/me');
    expect(init?.method).toBe('PATCH');
    expect(init?.body).toBe('{"display_name":"Fast Cuber","bio":null}');
    expect(useAuthStore.getState().user).toEqual(updated);
  });

  it('checks the fields before calling the API', async () => {
    renderRoutes(routes, '/account/edit');

    await replace('Username', 'a b');
    await replace('Name', '');
    await save();

    expect(screen.getByText('Use 3 to 30 letters, digits or underscores.')).toBeInTheDocument();
    expect(screen.getByText('Enter a name.')).toBeInTheDocument();
    // The first of them on the page.
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts a name of 30 characters, but not a longer one', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, testUser));
    renderRoutes(routes, '/account/edit');
    expect(
      screen.getByText('Shown next to your picture. Up to 30 characters.'),
    ).toBeInTheDocument();

    await replace('Name', 'x'.repeat(31));
    await save();
    expect(screen.getByText('Use at most 30 characters.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // An emoji counts as one character, as in the API.
    const longest = 'x'.repeat(29) + '🧊';
    await replace('Name', longest);
    await save();
    expect(await screen.findByText('Account')).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ display_name: longest }));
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

  it('reports a failure, keeps the changes and saves them on another try', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(503));
    renderRoutes(routes, '/account/edit');

    await replace('About you', 'New bio');
    await save();
    expect(await screen.findByText('The profile could not be saved')).toBeInTheDocument();
    expect(screen.getByLabelText('About you')).toHaveValue('New bio');

    fetchMock.mockResolvedValue(jsonResponse(200, { ...testUser, bio: 'New bio' }));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Account')).toBeInTheDocument();
    expect(screen.queryByText('The profile could not be saved')).not.toBeInTheDocument();
  });

  it('forgets a failure when the changes are changed', async () => {
    fetchMock.mockResolvedValue(jsonResponse(503));
    renderRoutes(routes, '/account/edit');
    await replace('About you', 'New bio');
    await save();
    await screen.findByText('The profile could not be saved');

    await userEvent.type(screen.getByLabelText('About you'), '!');

    await waitFor(() =>
      expect(screen.queryByText('The profile could not be saved')).not.toBeInTheDocument(),
    );
  });

  it('shows the new name and username while they are typed', async () => {
    renderRoutes(routes, '/account/edit');

    await replace('Name', 'Fast Cuber');
    await replace('Username', 'Faster');
    expect(screen.getByText('Fast Cuber')).toBeInTheDocument();
    expect(screen.getByText('@faster')).toBeInTheDocument();

    // Without a name there is nothing new to show.
    await replace('Name', '');
    expect(screen.getByText('Speedy Cuber')).toBeInTheDocument();
  });

  it('counts characters as the server does', async () => {
    renderRoutes(routes, '/account/edit');

    await replace('About you', 'Hi 👋 ');

    expect(screen.getByText('4 of 500')).toBeInTheDocument();
  });

  it('sends the changes once, however often the form is submitted', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderRoutes(routes, '/account/edit');

    await replace('Name', 'Fast Cuber');
    await userEvent.type(screen.getByLabelText('Name'), '{Enter}{Enter}');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Name')).toHaveAttribute('readonly');
  });

  it.each([
    [200, 'Profile saved'],
    [503, 'The profile could not be saved'],
  ])('reports a late %i without pulling back a user who left', async (status, message) => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    const router = renderRoutes(routes, '/account/edit');

    await replace('About you', 'New bio');
    await save();
    await act(() => router.navigate('/settings'));
    await act(async () => {
      answer(jsonResponse(status, { ...testUser, bio: 'New bio' }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(router.state.location.pathname).toBe('/settings');
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it('does not claim that unconfirmed changes were not saved', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    renderRoutes(routes, '/account/edit');

    await replace('About you', 'New bio');
    await save();

    expect(await screen.findByText('The server did not confirm your changes')).toBeInTheDocument();
  });
});
