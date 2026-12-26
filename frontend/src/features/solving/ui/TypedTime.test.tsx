import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { useTimeEntry } from '../model/timeEntry';
import {
  holdSpace,
  releaseSpace,
  renderTimer,
  resetSolvingStores,
  stubSolvingApi,
} from '../test/fixtures';

const { generateScramble } = vi.hoisted(() => ({ generateScramble: vi.fn() }));
vi.mock('../lib/generateScramble', () => ({ generateScramble }));

const field = () => screen.getByRole('textbox', { name: 'Time' });
const moves = () =>
  screen.getByRole('heading', { name: 'Scramble' }).nextElementSibling?.textContent?.trim();
const solves = () =>
  within(screen.getByRole('table', { name: 'Last solves' }))
    .getAllByRole('row')
    .slice(1)
    .map(({ children: [number, time] }) => `${number!.textContent} ${time!.textContent}`);

describe('typed times', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('anonymous');
    let count = 0;
    generateScramble.mockReset();
    generateScramble.mockImplementation(async () => ["R U R'", "F2 D L'", 'B2 U2 R'][count++ % 3]);
  });

  afterEach(() => vi.unstubAllGlobals());

  async function openField() {
    const view = renderTimer();
    await waitFor(() => expect(moves()).toBe("R U R'"));
    await userEvent.click(screen.getByRole('button', { name: 'Type times' }));
    return view;
  }

  it('takes the place of the clock, and gives it back', async () => {
    await openField();
    expect(field()).toHaveFocus();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start solve' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Use the clock' }));

    expect(screen.getByRole('timer')).toHaveTextContent('0.00');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('stays chosen on this device', async () => {
    const view = await openField();
    view.unmount();
    renderTimer();
    expect(field()).toBeInTheDocument();
    expect(localStorage.getItem('cubiland-time-entry')).toContain('"isTyped":true');
  });

  it('says how a time is read before it is saved', async () => {
    await openField();
    await userEvent.type(field(), '10245');
    expect(screen.getByRole('button', { name: 'Save 1:02.45' })).toBeInTheDocument();
    await userEvent.clear(field());
    await userEvent.type(field(), '9,876');
    expect(screen.getByRole('button', { name: 'Save 9.876' })).toBeInTheDocument();
  });

  it('adds the time with Enter, and waits for the next one', async () => {
    await openField();
    await userEvent.type(field(), '12.34{Enter}');

    expect(solves()).toEqual(['1 12.34']);
    expect(field()).toHaveValue('');
    expect(field()).toHaveAttribute('placeholder', '12.34');
    expect(field()).toHaveFocus();
    await waitFor(() => expect(moves()).toBe("F2 D L'"));

    await userEvent.type(field(), '987');
    await userEvent.click(screen.getByRole('button', { name: 'Save 9.87' }));

    expect(solves()).toEqual(['2 9.87', '1 12.34']);
    expect(field()).toHaveFocus();
  });

  it('takes a penalty afterwards, as the clock does', async () => {
    await openField();
    await userEvent.type(field(), '12.34{Enter}');
    await userEvent.click(screen.getByRole('button', { name: '+2' }));
    expect(field()).toHaveAttribute('placeholder', '14.34+');
    expect(screen.getByText('Type the time of the next solve.')).toBeInTheDocument();
  });

  it('does not save what is not a time', async () => {
    await openField();
    await userEvent.type(field(), '1:75');
    expect(screen.getByText('Write it like 12.34 or 1:02.45.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.type(field(), '{Enter}');

    expect(screen.getByRole('alert')).toHaveTextContent('Write it like 12.34 or 1:02.45.');
    expect(field()).toBeInvalid();
    expect(field()).toHaveValue('1:75');
    expect(screen.getByText('0 solves')).toBeInTheDocument();
  });

  it('does nothing on Enter in the empty field', async () => {
    await openField();
    await userEvent.type(field(), '{Enter}');
    expect(screen.getByText('0 solves')).toBeInTheDocument();
    expect(moves()).toBe("R U R'");
  });

  it('leaves the spacebar to the page', async () => {
    await openField();
    holdSpace();
    releaseSpace();
    expect(field()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop solve' })).not.toBeInTheDocument();
  });

  it('saves without a scramble when there is none', async () => {
    setAuthState('authenticated');
    generateScramble.mockReset();
    generateScramble.mockRejectedValue(new Error('No worker'));
    useTimeEntry.setState({ isTyped: true });
    const api = stubSolvingApi();
    renderTimer();
    await screen.findByText(/The scramble could not be prepared/);

    await userEvent.type(field(), '12.34{Enter}');

    await waitFor(() =>
      expect(api.solves).toMatchObject([{ duration_ms: 12_340, scramble: null }]),
    );
  });

  it('saves for a member who otherwise decides at each solve', async () => {
    setAuthState('authenticated');
    const api = stubSolvingApi();
    api.settings = { ...api.settings, auto_save_solves: false };
    await openField();
    await screen.findByRole('button', { name: 'Session 1' });

    await userEvent.type(field(), '12.34{Enter}');

    await waitFor(() =>
      expect(api.solves).toMatchObject([
        { duration_ms: 12_340, penalty: 'NONE', scramble: "R U R'", session_id: 'session-1' },
      ]),
    );
    expect(screen.queryByText('This solve is not saved.')).not.toBeInTheDocument();
  });
});
