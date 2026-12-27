import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Toaster } from '@/shared/ui';

import type { SharedResult } from '../lib/resultPicture';
import { ShareButton } from './ShareButton';

const { drawResult, encode, saveBlob } = vi.hoisted(() => ({
  drawResult: vi.fn(async () => {}),
  encode: vi.fn(),
  saveBlob: vi.fn(),
}));
vi.mock('../lib/resultPicture', () => ({ drawResult, SIDE: 1080 }));
vi.mock('@/shared/lib/pictureFile', () => ({ encode }));
vi.mock('@/shared/lib/saveFile', () => ({ saveBlob }));

const RESULT: SharedResult = {
  title: 'Personal best',
  puzzle: 'CUBE_3',
  time: '1:02.45',
  date: '26 December 2026',
  scramble: "R U R'",
};

async function openDialog() {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ShareButton result={RESULT} />
      <Toaster />
    </QueryClientProvider>,
  );
  await user.click(screen.getByRole('button', { name: 'Share' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Share your result' }));
  const press = (name: string) => user.click(dialog.getByRole('button', { name }));
  return { dialog, press };
}

/** A browser that can hand files to other apps, as those of phones can. */
function stubShare(share: (data: ShareData) => Promise<void>) {
  vi.stubGlobal(
    'navigator',
    Object.assign(Object.create(navigator), { canShare: () => true, share }),
  );
}

describe('ShareButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    encode.mockResolvedValue(new Blob(['picture'], { type: 'image/png' }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the picture and saves it', async () => {
    const { dialog, press } = await openDialog();
    expect(
      dialog.getByRole('img', { name: 'Personal best: 1:02.45, 26 December 2026' }),
    ).toBeInTheDocument();
    expect(drawResult).toHaveBeenCalledWith(expect.any(HTMLCanvasElement), RESULT);
    expect(dialog.queryByRole('button', { name: 'Share picture' })).not.toBeInTheDocument();

    await press('Save picture');

    // A file name cannot have a colon.
    await waitFor(() =>
      expect(saveBlob).toHaveBeenCalledWith('cubiland-1-02.45.png', expect.any(File)),
    );
  });

  it('hands the picture to another app', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>().mockResolvedValue();
    stubShare(share);
    const { press } = await openDialog();

    await press('Share picture');

    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    expect(share.mock.calls[0]![0].files![0]).toMatchObject({
      name: 'cubiland-1-02.45.png',
      type: 'image/png',
    });
  });

  it('says nothing when the user does not choose an app', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('Closed', 'AbortError'));
    stubShare(share);
    const { dialog, press } = await openDialog();

    await press('Share picture');

    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    await dialog.findByRole('button', { name: 'Share picture' });
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says when it did not work', async () => {
    encode.mockRejectedValue(new Error('The canvas has no picture.'));
    const { dialog, press } = await openDialog();

    await press('Save picture');

    expect(await dialog.findByText('That did not work. Try another way.')).toBeInTheDocument();
  });

  it('copies the picture where it cannot be shared', async () => {
    vi.stubGlobal('ClipboardItem', class {});
    const { press } = await openDialog();
    const write = vi.spyOn(navigator.clipboard, 'write').mockResolvedValue();

    await press('Copy picture');

    expect(write).toHaveBeenCalledOnce();
    expect((await screen.findAllByText('The picture is copied'))[0]).toBeInTheDocument();
  });
});
