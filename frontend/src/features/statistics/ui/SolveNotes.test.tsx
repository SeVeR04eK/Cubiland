import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import type { Solve } from '@/features/solving';
import {
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';

import { renderStatistics } from '../test/fixtures';

const SCRAMBLE = "U R U'";
const SOLUTION = "y // inspection\nU F' // pair\nU'";

const section = () => within(screen.getByRole('region', { name: 'Notes' }));
const dialog = () => within(screen.getByRole('dialog', { name: 'Notes on this solve' }));

async function openSolve(changes: Partial<Solve> = {}) {
  const api = stubSolvingApi([session('one', 'Evening')]);
  api.solves = [storedSolve('a', 'one', { scramble: SCRAMBLE, duration_ms: 2_000, ...changes })];
  renderStatistics('/statistics/history/a');
  const user = userEvent.setup();
  await screen.findByRole('region', { name: 'Notes' });
  return { api, user };
}

describe('the notes on a solve', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('can be written, and the list shows that there are some', async () => {
    const { api, user } = await openSolve();
    expect(screen.queryByText('with notes')).not.toBeInTheDocument();
    await user.click(section().getByRole('button', { name: 'Add notes or the solution' }));

    await user.type(dialog().getByLabelText('Note'), ' Easy cross ');
    await user.type(dialog().getByLabelText('Solution'), "y{Enter}U F' U'");
    expect(dialog().getByText('3 turns, 1.5 a second. The cube is solved.')).toBeInTheDocument();
    await user.click(dialog().getByRole('button', { name: 'Save notes' }));

    expect(await section().findByText('Easy cross')).toBeInTheDocument();
    expect(api.solves[0]).toMatchObject({ note: 'Easy cross', reconstruction: "y\nU F' U'" });
    expect(screen.getByText('with notes')).toBeInTheDocument();
  });

  it('show the steps, and the cube after the chosen one', async () => {
    const { user } = await openSolve({ reconstruction: SOLUTION });
    const step = (name: RegExp) => section().getByRole('button', { name });
    const cube = () =>
      screen.getByRole('region', { name: 'Notes' }).querySelector('svg:not(button *)');
    const afterInspection = cube()?.outerHTML;
    expect(section().getAllByRole('listitem')).toHaveLength(3);
    expect(section().getByText('3 turns, 1.5 a second.')).toBeInTheDocument();
    expect(step(/^inspection/)).toHaveAttribute('aria-pressed', 'true');

    await user.click(step(/^pair/));

    expect(step(/^inspection/)).toHaveAttribute('aria-pressed', 'false');
    expect(step(/^pair/)).toHaveAttribute('aria-pressed', 'true');
    expect(cube()?.outerHTML).not.toBe(afterInspection);
  });

  it('say when the moves do not solve the scramble', async () => {
    await openSolve({ reconstruction: 'R U' });
    expect(
      section().getByText('2 turns, 1.0 a second. They do not solve this scramble.'),
    ).toBeInTheDocument();
  });

  it('name what is no move', async () => {
    const { api, user } = await openSolve({ reconstruction: SOLUTION });
    await user.click(section().getByRole('button', { name: 'Edit the notes' }));
    const field = dialog().getByLabelText('Solution');
    expect(field).toHaveValue(SOLUTION);

    await user.type(field, ' Q');
    await user.click(dialog().getByRole('button', { name: 'Save notes' }));

    expect(dialog().getByText('“Q” in line 3 is not a move.')).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(api.solves[0]?.reconstruction).toBe(SOLUTION);
  });

  it('can be changed beside a saved solution that cannot be read', async () => {
    const { api, user } = await openSolve({ note: 'Popped', reconstruction: 'Q' });
    await user.click(section().getByRole('button', { name: 'Edit the notes' }));
    await user.type(dialog().getByLabelText('Note'), ' a corner');
    await user.click(dialog().getByRole('button', { name: 'Save notes' }));

    await waitFor(() => expect(api.solves[0]?.note).toBe('Popped a corner'));
    expect(api.solves[0]?.reconstruction).toBe('Q');
  });

  it('are kept when the dialog closes by accident, and dropped with "Cancel"', async () => {
    const { user } = await openSolve({ note: 'Popped' });
    const edit = () => user.click(section().getByRole('button', { name: 'Edit the notes' }));
    await edit();
    await user.type(dialog().getByLabelText('Note'), ' a corner');
    await user.keyboard('{Escape}');
    await edit();
    expect(dialog().getByLabelText('Note')).toHaveValue('Popped a corner');

    await user.click(dialog().getByRole('button', { name: 'Cancel' }));
    await edit();

    expect(dialog().getByLabelText('Note')).toHaveValue('Popped');
  });

  it('are removed with an empty field', async () => {
    const { api, user } = await openSolve({ note: 'Popped' });
    await user.click(section().getByRole('button', { name: 'Edit the notes' }));
    await user.clear(dialog().getByLabelText('Note'));
    await user.click(dialog().getByRole('button', { name: 'Save notes' }));

    await waitFor(() => expect(api.solves[0]?.note).toBeNull());
    expect(
      await section().findByRole('button', { name: 'Add notes or the solution' }),
    ).toBeInTheDocument();
  });

  it('come back with a deleted solve', async () => {
    const { api, user } = await openSolve({ note: 'Popped' });
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete solve' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Undo' }));

    await waitFor(() => expect(api.solves[0]?.note).toBe('Popped'));
  });
});
