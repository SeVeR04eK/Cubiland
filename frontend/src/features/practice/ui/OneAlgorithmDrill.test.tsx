import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { newId } from '@/features/solving';
import { holdSpace, releaseSpace, stubPhone } from '@/features/solving/test/fixtures';

import type { FinishedDrill, TimedAttempt } from '../model/finishedDrill';
import { useVisitorResults } from '../model/visitorResults';
import { renderPractice, storedResult, stubPracticeApi } from '../test/fixtures';

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const button = (name: string) => screen.getByRole('button', { name });
const lastRun = storedResult({
  drill: 'ONE_ALGORITHM',
  case_id: 'pll-ua',
  attempt_count: 10,
  success_count: null,
  average_ms: 3_340,
});

/** Does the moves once with the keyboard, which really has to be held for a moment. */
async function doWithKeyboard(durationMs: number) {
  holdSpace();
  await screen.findByText('Release to start');
  releaseSpace(1_000);
  await screen.findByText('Press any key after the last move.');
  await act(async () => {
    holdSpace(1_000 + durationMs);
    releaseSpace(1_050 + durationMs);
  });
}

function clickAt(name: RegExp, time: number) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'timeStamp', { value: time });
  fireEvent(screen.getByRole('button', { name }), event);
}

/** Does the moves once with the buttons. */
function doWithButtons(durationMs: number) {
  clickAt(/^(Start|Once more)$/, 1_000);
  clickAt(/^Done$/, 1_000 + durationMs);
}

/** Opens the result of ten times of T, 3 seconds each. */
function renderResult() {
  const finished: FinishedDrill<TimedAttempt> = {
    userId: testUser.id,
    result: {
      id: newId(),
      drill: 'ONE_ALGORITHM',
      case_id: 'pll-t',
      attempt_count: 10,
      average_ms: 3_000,
      finished_at: '2026-12-25T18:00:00.000Z',
    },
    attempts: Array.from({ length: 10 }, () => ({
      id: newId(),
      caseId: 'pll-t',
      timeMs: 3_000,
      performedAt: '2026-12-25T17:59:00.000Z',
      succeeded: true,
    })),
  };
  renderPractice({ pathname: '/practice/one-algorithm/result', state: finished });
}

describe('One algorithm, ten times', () => {
  beforeEach(() => {
    useVisitorResults.setState({ results: {} });
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('the choice of the case', () => {
    const chosen = () =>
      within(screen.getByRole('group', { name: 'Case' }))
        .getAllByRole('button', { pressed: true })
        .map(({ textContent }) => textContent);

    it('begins with T and keeps the case in the address', async () => {
      stubPracticeApi();
      const router = renderPractice('/practice/one-algorithm');

      expect(await screen.findByText('T, 14 moves')).toBeInTheDocument();
      expect(chosen()).toEqual(['T']);
      await userEvent.click(button('Jb'));
      expect(chosen()).toEqual(['Jb']);
      expect(router.state.location.search).toBe('?case=pll-jb');

      await userEvent.click(screen.getByRole('link', { name: 'Start ten times' }));
      expect(await heading('Jb')).toBeInTheDocument();
    });

    it('has the moves that the user has chosen', async () => {
      const api = stubPracticeApi();
      api.choices = [{ case_id: 'pll-t', moves: "R2 U R2 U' R2 U' D R2 U' R2 U R2 D'" }];
      renderPractice('/practice/one-algorithm');

      expect(await screen.findByText('T, 13 moves')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('link', { name: 'Start ten times' }));
      expect(await screen.findByLabelText('The moves of T')).toHaveTextContent(
        "R2 U R2 U' R2 U' D R2 U' R2 U R2 D'",
      );
    });

    it('goes on with the case of the last time', async () => {
      stubPracticeApi([lastRun]);
      renderPractice('/practice/one-algorithm');

      expect(await screen.findByText('Last time: Ua in 3.34 s')).toBeInTheDocument();
      expect(chosen()).toEqual(['Ua']);
    });

    it('takes a case of OLL from the address, and T for one that does not exist', async () => {
      stubPracticeApi([lastRun]);
      renderPractice('/practice/one-algorithm?case=oll-1');
      expect(await screen.findByText('Last time: Ua in 3.34 s')).toBeInTheDocument();
      expect(screen.getByText(/^OLL 1, /)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('link', { name: 'Start ten times' }));
      expect(await heading('OLL 1')).toBeInTheDocument();

      renderPractice('/practice/one-algorithm/run?case=pll-x');
      expect(await heading('T')).toBeInTheDocument();
    });

    it('is a dialog on a phone', async () => {
      stubPhone();
      stubPracticeApi();
      renderPractice('/practice/one-algorithm');

      await userEvent.click(await screen.findByRole('button', { name: 'Choose another' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Case' }));
      await userEvent.click(dialog.getByRole('button', { name: 'Y' }));
      await userEvent.click(dialog.getByRole('button', { name: 'Done' }));
      expect(screen.getAllByText('Y, 17 moves')[0]).toBeInTheDocument();
    });
  });

  it('measures ten times and saves their average with the case', async () => {
    const api = stubPracticeApi();
    renderPractice('/practice/one-algorithm/run?case=pll-t');
    await heading('T');

    await doWithKeyboard(4_000);
    for (let index = 1; index < 9; index += 1) doWithButtons(index < 5 ? 4_000 : 3_000);
    await doWithKeyboard(3_000);
    expect(screen.getByText('Time 10 of 10')).toBeInTheDocument();
    expect(button('See the result')).toHaveFocus();
    await userEvent.keyboard(' ');

    expect(await heading('T in 3.50 s')).toBeInTheDocument();
    expect(
      screen.getByText('The best was 3.00 s. The second half was 1.00 s faster than the first.'),
    ).toBeInTheDocument();
    const times = within(screen.getByRole('list', { name: 'The times' }));
    expect(times.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      ...Array<string>(5).fill('4.00'),
      '3.00Best',
      ...Array<string>(4).fill('3.00'),
    ]);
    await waitFor(() => expect(api.saved).toHaveLength(1));
    expect(api.saved[0]).toMatchObject({
      drill: 'ONE_ALGORITHM',
      case_id: 'pll-t',
      attempt_count: 10,
      average_ms: 3_500,
    });
    expect(api.saved[0]).not.toHaveProperty('success_count');
    expect(api.attempts.map(({ path, duration_ms }) => [path, duration_ms])).toEqual([
      ...Array(5).fill(['/algorithms/pll-t/attempts', 4_000]),
      ...Array(5).fill(['/algorithms/pll-t/attempts', 3_000]),
    ]);

    expect(screen.getByRole('link', { name: 'Ten more times' })).toHaveAttribute(
      'href',
      '/practice/one-algorithm/run?case=pll-t',
    );
    await userEvent.click(screen.getByRole('link', { name: 'Another case' }));
    expect(await screen.findByText('Last time: T in 3.50 s')).toBeInTheDocument();
  });

  it('saves the times and the result together when it is tried again', async () => {
    const api = stubPracticeApi();
    api.fails = true;
    renderResult();
    const again = await screen.findByRole('button', { name: 'Save it again' });
    expect(api.saved).toHaveLength(0);

    api.fails = false;
    await userEvent.click(again);
    await waitFor(() => expect(api.saved).toHaveLength(1));
    expect(api.attempts).toHaveLength(10);
    expect(new Set(api.attempts.map(({ id }) => id)).size).toBe(10);
  });

  it('keeps the result out of the account of someone who signs in meanwhile', async () => {
    const api = stubPracticeApi();
    let goOn = () => {};
    api.pause = new Promise((resolve) => (goOn = resolve));
    renderResult();
    await heading('T in 3.00 s');

    act(() => setAuthState('authenticated', { ...testUser, id: 'someone-else' }));
    await act(async () => goOn());
    await waitFor(() => expect(api.attempts).toHaveLength(10));
    await act(async () => {});
    expect(api.saved).toHaveLength(0);
    expect(screen.queryByText('This result is not saved yet.')).not.toBeInTheDocument();
  });

  it('can be done with the buttons, and leaves out a time that went wrong', async () => {
    stubPracticeApi();
    renderPractice('/practice/one-algorithm/run');
    await heading('T');

    fireEvent.click(button('Start'));
    fireEvent.click(button('Done'));
    expect(await screen.findByText('Time 2 of 10')).toBeInTheDocument();

    await userEvent.click(button('Leave this time out'));
    expect(screen.getByText('Time 1 of 10')).toBeInTheDocument();
    expect(button('Start')).toBeInTheDocument();
  });
});
