import { act, screen, waitFor, within } from '@testing-library/react';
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

const AT = 1_798_312_865;
const solves = (count: number, first = 10_000) =>
  Array.from({ length: count }, (_, index) => [[0, first + index], 'R U', '', AT + index]);

/** A file with these sessions: the name, the solves and the kind of scramble. */
function csTimerFile(...sessions: [string, unknown[], string?][]) {
  const data = sessions.map(([name, , scrType], index) => [index + 1, { name, opt: { scrType } }]);
  const text = JSON.stringify({
    ...Object.fromEntries(sessions.map(([, list], index) => [`session${index + 1}`, list])),
    properties: { sessionData: JSON.stringify(Object.fromEntries(data)) },
  });
  return new File([text], 'cstimer.txt', { type: 'text/plain' });
}

describe('importing solves', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  async function openDialog(file?: File) {
    const api = stubSolvingApi([session('evenings', 'Evenings')]);
    api.solves = [storedSolve('solve-1', 'evenings')];
    renderStatistics('/statistics/history');
    await userEvent.click(await screen.findByRole('button', { name: 'Import' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Import from csTimer' }));
    if (file) await userEvent.upload(dialog.getByLabelText('File from csTimer'), file);
    return { api, dialog };
  }

  it('adds the chosen sessions, to one with the same name or to a new one', async () => {
    const { api, dialog } = await openDialog(
      csTimerFile(['Evenings', solves(2)], ['Slow', solves(3, 20_000)], ['Not this', solves(4)]),
    );
    expect(await dialog.findByRole('checkbox', { name: 'Evenings 2 solves' })).toBeChecked();
    await userEvent.click(dialog.getByRole('checkbox', { name: 'Not this 4 solves' }));

    await userEvent.click(dialog.getByRole('button', { name: 'Import 5 solves' }));

    expect(await screen.findByText('5 solves imported')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.sessions.map(({ name }) => name).toSorted()).toEqual(['Evenings', 'Slow']);
    const slow = api.sessions.find(({ name }) => name === 'Slow')!.id;
    const times = (id: string) =>
      api.solves.filter(({ session_id }) => session_id === id).map((solve) => solve.duration_ms);
    expect(times('evenings').toSorted()).toEqual([10_000, 10_001, 12_340]);
    expect(times(slow).toSorted()).toEqual([20_000, 20_001, 20_002]);
    // The page shows them at once.
    expect(await screen.findAllByRole('link', { name: /^20\.00/ })).not.toHaveLength(0);
  });

  it('says which solves the user already had', async () => {
    const { dialog } = await openDialog(csTimerFile(['Evenings', solves(3)]));
    await userEvent.click(await dialog.findByRole('button', { name: 'Import 3 solves' }));
    await screen.findByText('3 solves imported');

    await userEvent.click(screen.getByRole('button', { name: 'Import' }));
    await userEvent.upload(
      dialog.getByLabelText('File from csTimer'),
      csTimerFile(['Evenings', solves(4)]),
    );
    await userEvent.click(await dialog.findByRole('button', { name: 'Import 4 solves' }));

    expect(await screen.findByText('1 solve imported')).toBeInTheDocument();
    expect(screen.getByText('You already had the other 3.')).toBeInTheDocument();
  });

  it('puts each cube into a session of its own', async () => {
    const { api, dialog } = await openDialog(
      csTimerFile(['Evenings', solves(2)], ['Evenings', solves(1, 60_000), '444wca']),
    );
    expect(await dialog.findByRole('checkbox', { name: 'Evenings 4×4×4, 1 solve' })).toBeChecked();

    await userEvent.click(dialog.getByRole('button', { name: 'Import 3 solves' }));

    expect(await screen.findByText('3 solves imported')).toBeInTheDocument();
    expect(api.sessions.map(({ name, puzzle }) => [name, puzzle])).toEqual([
      ['Evenings', 'CUBE_4'],
      ['Evenings', 'CUBE_3'],
    ]);
  });

  it('leaves out other puzzles and says so', async () => {
    const { dialog } = await openDialog(
      csTimerFile(['Main', solves(1)], ['Pyraminx', solves(5), 'pyrso']),
    );
    expect(await dialog.findByRole('button', { name: 'Import 1 solve' })).toBeEnabled();
    expect(dialog.queryByRole('checkbox', { name: /Pyraminx/ })).not.toBeInTheDocument();
    expect(
      dialog.getByText(/Left out, because they are not for the 2×2×2, 3×3×3 or 4×4×4: Pyraminx\./),
    ).toBeInTheDocument();
  });

  it('says when a file has nothing to import, and takes another one', async () => {
    const { dialog } = await openDialog(new File(['Hello'], 'notes.txt', { type: 'text/plain' }));
    expect(await dialog.findByText(/This is not a file from csTimer/)).toBeInTheDocument();

    const upload = (file: File) =>
      userEvent.upload(dialog.getByLabelText('File from csTimer'), file);
    await upload(csTimerFile(['Pyraminx', solves(5), 'pyrso']));
    expect(
      await dialog.findByText('This file has no solves of the 2×2×2, 3×3×3 or 4×4×4.'),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();

    await upload(csTimerFile(['Main', solves(2)]));
    expect(await dialog.findByRole('button', { name: 'Import 2 solves' })).toBeInTheDocument();
    expect(dialog.queryByText(/no solves of the/)).not.toBeInTheDocument();
  });

  it('forgets a file when another one is chosen before it is read', async () => {
    const { dialog } = await openDialog();
    const slow = csTimerFile(['Slow', solves(9)]);
    let finish = () => {};
    const content = await slow.text();
    slow.text = () => new Promise((resolve) => (finish = () => resolve(content)));

    const input = dialog.getByLabelText('File from csTimer');
    await userEvent.upload(input, slow);
    await userEvent.upload(input, csTimerFile(['Main', solves(2)]));
    await dialog.findByRole('button', { name: 'Import 2 solves' });
    await act(async () => finish());

    expect(dialog.getByRole('button', { name: 'Import 2 solves' })).toBeInTheDocument();
  });

  it('sends a long session in parts, and goes on after a failure', async () => {
    const { api, dialog } = await openDialog(csTimerFile(['Long', solves(2_500)]));
    api.failures['POST /solves/import'] = 'network-error';
    const start = await dialog.findByRole('button', { name: 'Import 2,500 solves' });
    await userEvent.click(start);
    expect(await dialog.findByText(/none is added twice/)).toBeInTheDocument();

    api.failures = {};
    api.requests.length = 0;
    await userEvent.click(dialog.getByRole('button', { name: 'Import 2,500 solves' }));

    expect(await screen.findByText('2,500 solves imported')).toBeInTheDocument();
    const asked = api.requests.map(({ request }) => request);
    expect(asked.filter((request) => request === 'POST /solves/import')).toHaveLength(3);
    // The session of the first attempt is used again.
    expect(asked).not.toContain('POST /solve-sessions');
    expect(api.sessions.filter(({ name }) => name === 'Long')).toHaveLength(1);
  });

  it('can be reached before there are any solves', async () => {
    stubSolvingApi();
    renderStatistics('/statistics/history');
    await userEvent.click(await screen.findByRole('button', { name: 'Import from csTimer' }));
    expect(screen.getByRole('dialog', { name: 'Import from csTimer' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
