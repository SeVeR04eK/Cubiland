import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import {
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';

import { renderStatistics } from '../test/fixtures';

const { saveFile } = vi.hoisted(() => ({ saveFile: vi.fn() }));
vi.mock('@/shared/lib/saveFile', () => ({ saveFile }));

function stubSolves(count = 3) {
  const api = stubSolvingApi([session('evenings', 'Evenings'), session('main', 'Session 1')]);
  // Newest first; every third is of the evenings.
  api.solves = Array.from({ length: count }, (_, index) =>
    storedSolve(`solve-${count - index}`, (count - index) % 3 === 0 ? 'evenings' : 'main', {
      duration_ms: 10_000 + count - index,
      solved_at: new Date(Date.UTC(2026, 10, 11, 18) + (count - index) * 60_000).toISOString(),
    }),
  );
  for (const item of api.sessions) {
    item.solve_count = api.solves.filter(({ session_id }) => session_id === item.id).length;
  }
  return api;
}

describe('exporting solves', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
    saveFile.mockReset();
  });

  afterEach(() => vi.unstubAllGlobals());

  async function openDialog(path = '/statistics/history') {
    renderStatistics(path);
    const button = await screen.findByRole('button', { name: 'Export' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    return within(screen.getByRole('dialog', { name: 'Export solves' }));
  }

  it('saves the solves of all sessions for a spreadsheet', async () => {
    stubSolves();
    const dialog = await openDialog();
    expect(dialog.getByText('3 solves of all your sessions.')).toBeInTheDocument();

    await userEvent.click(dialog.getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
    const [name, type, text] = saveFile.mock.calls[0]!;
    expect(name).toMatch(/^cubiland-solves-\d{4}-\d\d-\d\d\.csv$/);
    expect(type).toBe('text/csv');
    expect(
      text
        .split('\r\n')
        .slice(1, -1)
        .map((line: string) => line.split(',').slice(0, 4).join()),
    ).toEqual(['Evenings,3×3×3,1,10.003', 'Session 1,3×3×3,1,10.001', 'Session 1,3×3×3,2,10.002']);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('saves only the chosen session, for csTimer', async () => {
    stubSolves();
    const dialog = await openDialog('/statistics/history?session=main');
    expect(dialog.getByText('2 solves of the session “Session 1”.')).toBeInTheDocument();

    await userEvent.click(dialog.getByRole('radio', { name: 'csTimer' }));
    expect(dialog.getByText(/csTimer replaces its own solves and settings/)).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
    const [name, type, text] = saveFile.mock.calls[0]!;
    expect(name).toMatch(/\.txt$/);
    expect(type).toBe('text/plain');
    const file = JSON.parse(text);
    expect(file.session1.map(([[, ms]]: [[number, number]]) => ms)).toEqual([10_001, 10_002]);
    expect(file.session2).toBeUndefined();
  });

  it('reads long histories in several parts', async () => {
    const api = stubSolves(1_500);
    const dialog = await openDialog();
    api.requests.length = 0;
    await userEvent.click(dialog.getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
    expect(saveFile.mock.calls[0]![2].split('\r\n')).toHaveLength(1_502);
    expect(api.requests.map(({ request }) => request)).toEqual(['GET /solves', 'GET /solves']);
  });

  it('leaves out no solve when another one is deleted meanwhile', async () => {
    const api = stubSolves(1_500);
    const dialog = await openDialog();
    const answer = fetch;
    vi.stubGlobal('fetch', async (...request: Parameters<typeof fetch>) => {
      const response = await answer(...request);
      // The oldest one, after it was read.
      if (api.solves.length === 1_500) api.solves.pop();
      return response;
    });
    await userEvent.click(dialog.getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
    expect(saveFile.mock.calls[0]![2].split('\r\n')).toHaveLength(1_501);
  });

  it('saves no file after it was cancelled', async () => {
    stubSolves();
    const dialog = await openDialog();
    const answer = fetch;
    let isAborted: boolean | undefined;
    vi.stubGlobal('fetch', async (...request: Parameters<typeof fetch>) => {
      const signal = request[1]?.signal;
      await new Promise((resolve) => signal?.addEventListener('abort', resolve));
      isAborted = signal?.aborted;
      signal?.throwIfAborted();
      return answer(...request);
    });
    await userEvent.click(dialog.getByRole('button', { name: 'Download' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(isAborted).toBe(true));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('says when the solves could not be loaded, and tries again', async () => {
    const api = stubSolves();
    const dialog = await openDialog();
    api.failures['GET /solves'] = 'network-error';
    await userEvent.click(dialog.getByRole('button', { name: 'Download' }));

    expect(await dialog.findByText('Your solves could not be loaded. Try again.')).toBeVisible();
    expect(saveFile).not.toHaveBeenCalled();

    api.failures = {};
    await userEvent.click(dialog.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
  });
});
