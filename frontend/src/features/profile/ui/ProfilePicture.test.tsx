import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { jsonResponse, setAuthState, testUser } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { useToastStore } from '@/shared/ui/Toast/toastStore';
import { pictureUpload, stubPictures } from '@/test/stubPictures';

import { EditProfilePage } from './EditProfilePage';

const MEDIA_ID = '20bcd902-0d47-402c-aaf3-a43ad867b07a';
const WITH_PICTURE = { ...testUser, avatar_media_id: MEDIA_ID };

describe('ProfilePicture', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let drawImage: ReturnType<typeof stubPictures>['drawImage'];

  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated', testUser);
    vi.stubGlobal('fetch', fetchMock);
    ({ drawImage } = stubPictures());
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const open = () =>
    renderRoutes(
      [
        {
          path: '/account/edit',
          element: (
            <QueryClientProvider client={new QueryClient()}>
              <EditProfilePage />
            </QueryClientProvider>
          ),
        },
      ],
      '/account/edit',
    );
  const choose = (text?: string) =>
    userEvent.upload(screen.getByLabelText('Picture'), pictureUpload(text));
  /** The square of the picture that was drawn last. */
  const shown = () => drawImage.mock.lastCall?.slice(1, 5);
  const user = () => useAuthStore.getState().user;

  it('sends the square that the user chose', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, WITH_PICTURE));
    open();

    await choose();
    const dialog = await screen.findByRole('dialog', { name: 'Choose what to show' });
    expect(shown()).toEqual([100, 0, 100, 100]);

    fireEvent.change(within(dialog).getByLabelText('Size'), { target: { value: '2' } });
    expect(shown()).toEqual([125, 25, 50, 50]);

    within(dialog).getByRole('application').focus();
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');
    expect(shown()).toEqual([123, 23, 50, 50]);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Move left' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Move up' }));
    expect(shown()).toEqual([125, 25, 50, 50]);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Move right' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Move down' }));
    expect(shown()).toEqual([123, 23, 50, 50]);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Save picture' }));
    await waitFor(() => expect(user()).toEqual(WITH_PICTURE));

    const [url, request] = fetchMock.mock.lastCall!;
    expect(String(url)).toMatch(/\/users\/me\/avatar$/);
    expect(request?.method).toBe('PUT');
    expect(new Headers(request?.headers).get('Content-Type')).toBe('image/webp');
    expect(request?.body).toBeInstanceOf(Blob);
    expect(document.querySelector('main img')).toHaveAttribute(
      'src',
      expect.stringMatching(new RegExp(`/media/${MEDIA_ID}$`)),
    );
  });

  it('says so when the file is no picture', async () => {
    open();

    await choose('text');

    expect(await screen.findByRole('alert')).toHaveTextContent('This file cannot be opened.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    [422, 'This picture was not accepted.'],
    [429, 'Try again in an hour.'],
    [503, 'Pictures cannot be saved at the moment.'],
    [500, 'The picture was not saved.'],
  ])('keeps the dialog open after the error %i', async (status, message) => {
    fetchMock.mockResolvedValue(jsonResponse(status, { error: { code: 'ERROR', message: '' } }));
    open();
    await choose();

    await userEvent.click(await screen.findByRole('button', { name: 'Save picture' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(user()).toEqual(testUser);
  });

  it('removes the picture', async () => {
    setAuthState('authenticated', WITH_PICTURE);
    fetchMock.mockResolvedValue(jsonResponse(200, testUser));
    open();

    await userEvent.click(screen.getByRole('button', { name: 'Remove picture' }));

    expect(await screen.findByRole('button', { name: 'Use your own picture' })).toHaveFocus();
    expect(fetchMock.mock.lastCall?.[1]?.method).toBe('DELETE');
    expect(document.querySelector('main img')).toBeNull();
  });

  it('does not offer pictures when the server cannot store them', () => {
    setAuthState('authenticated', { ...testUser, is_avatar_editable: false });
    open();

    expect(screen.getByText(/cube face made from your name/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /picture/ })).not.toBeInTheDocument();
  });
});
