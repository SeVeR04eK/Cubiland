import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { holdSpace, releaseSpace, stubPhone } from '@/features/solving/test/fixtures';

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

/** Does the moves once with the keyboard, in so many milliseconds. */
async function doOnce(durationMs: number) {
  holdSpace();
  await screen.findByText('Release to start');
  releaseSpace(1_000);
  await screen.findByText('Press any key after the last move.');
  await act(async () => {
    holdSpace(1_000 + durationMs);
    releaseSpace(1_050 + durationMs);
  });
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

    for (let index = 0; index < 10; index += 1) await doOnce(index < 5 ? 4_000 : 3_000);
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

    expect(screen.getByRole('link', { name: 'Ten more times' })).toHaveAttribute(
      'href',
      '/practice/one-algorithm/run?case=pll-t',
    );
    await userEvent.click(screen.getByRole('link', { name: 'Another case' }));
    expect(await screen.findByText('Last time: T in 3.50 s')).toBeInTheDocument();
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
