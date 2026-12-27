import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { holdSpace, releaseSpace } from '@/features/solving/test/fixtures';

import { useVisitorResults } from '../model/visitorResults';
import { renderPractice, stubPracticeApi } from '../test/fixtures';

// jsdom has no web workers, so the scrambles are made up here.
const { generateScramble } = vi.hoisted(() => ({ generateScramble: vi.fn() }));
vi.mock('@/features/solving/lib/generateScramble', () => ({ generateScramble }));

const SCRAMBLES = ["R U R'", "F2 D L'", 'B2 U2 R', "L' D2 F"];

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const button = (name: string) => screen.getByRole('button', { name });
const moves = () =>
  screen.getByRole('heading', { name: 'Scramble' }).nextElementSibling?.textContent?.trim();
const untilScramble = (scramble: string) => waitFor(() => expect(moves()).toBe(scramble));

describe('the drills', () => {
  beforeEach(() => {
    useVisitorResults.setState({ results: {} });
    setAuthState('authenticated');
    let count = 0;
    generateScramble.mockReset();
    generateScramble.mockImplementation(async () => SCRAMBLES[count++ % SCRAMBLES.length]);
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('White cross', () => {
    /** Answers all three scrambles: the second one had a stop. */
    async function buildCrosses() {
      await untilScramble(SCRAMBLES[0]!);
      await userEvent.click(button('Built in one go'));
      await untilScramble(SCRAMBLES[1]!);
      await userEvent.keyboard('2');
      await untilScramble(SCRAMBLES[2]!);
      await userEvent.keyboard('1');
    }

    it('asks about three scrambles and shows and saves how they went', async () => {
      const api = stubPracticeApi();
      const router = renderPractice('/practice/white-cross/run');
      expect(await screen.findByText('Scramble 1 of 3')).toBeInTheDocument();

      await buildCrosses();

      expect(await heading('2 of 3 in one go')).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/practice/white-cross/result');
      expect(
        screen.getAllByRole('listitem').map((item) => item.querySelector('div')?.textContent),
      ).toEqual([
        `Built in one go${SCRAMBLES[0]}`,
        `Stopped on the way${SCRAMBLES[1]}`,
        `Built in one go${SCRAMBLES[2]}`,
      ]);
      expect(screen.getByText(/^Set up the red one again/)).toBeInTheDocument();
      await waitFor(() => expect(api.saved).toHaveLength(1));
      expect(api.saved[0]).toEqual({
        id: expect.any(String),
        drill: 'WHITE_CROSS',
        attempt_count: 3,
        success_count: 2,
        finished_at: expect.any(String),
      });

      await userEvent.click(screen.getByRole('link', { name: 'All drills' }));
      expect(await screen.findByText('Last time: 2 of 3 in one go')).toBeInTheDocument();
    });

    it('takes no key while the focus is elsewhere', async () => {
      stubPracticeApi();
      renderPractice('/practice/white-cross/run');
      await untilScramble(SCRAMBLES[0]!);
      expect(screen.getByRole('main')).toHaveFocus();

      screen.getByRole('main').blur();
      await userEvent.keyboard('1');
      expect(screen.getByText('Scramble 1 of 3')).toBeInTheDocument();

      // A click beside the answers is enough.
      await userEvent.click(screen.getByRole('heading', { name: 'Plan the whole cross first' }));
      await userEvent.keyboard('1');
      expect(await screen.findByText('Scramble 2 of 3')).toBeInTheDocument();
    });

    it('waits for the scramble before it takes an answer', async () => {
      stubPracticeApi();
      let arrive: (moves: string) => void = () => {};
      generateScramble.mockImplementationOnce(
        () => new Promise<string>((resolve) => (arrive = resolve)),
      );
      renderPractice('/practice/white-cross/run');

      expect(button('Built in one go')).toHaveAttribute('aria-disabled', 'true');
      await userEvent.keyboard('1');
      await userEvent.click(button('Built in one go'));
      expect(screen.getByText('Scramble 1 of 3')).toBeInTheDocument();

      await act(async () => arrive("U R U'"));
      await userEvent.click(button('Built in one go'));
      expect(await screen.findByText('Scramble 2 of 3')).toBeInTheDocument();
    });

    it('leaves no result when it is stopped', async () => {
      const api = stubPracticeApi();
      const router = renderPractice('/practice/white-cross/run');
      await untilScramble(SCRAMBLES[0]!);
      await userEvent.click(button('Built in one go'));

      await userEvent.click(screen.getByRole('link', { name: 'Stop' }));
      expect(router.state.location.pathname).toBe('/practice/white-cross');
      expect(await screen.findByText('From lesson 2')).toBeInTheDocument();
      expect(api.saved).toEqual([]);
    });

    it('says when the result is not saved, and saves it again', async () => {
      const api = stubPracticeApi();
      api.fails = true;
      renderPractice('/practice/white-cross/run');
      await buildCrosses();

      expect(await screen.findByText('This result is not saved yet.')).toBeInTheDocument();
      api.fails = false;
      await userEvent.click(button('Save it again'));
      await waitFor(() =>
        expect(screen.queryByText('This result is not saved yet.')).not.toBeInTheDocument(),
      );
      expect(api.saved).toHaveLength(1);
    });

    it('keeps the result of a visitor in the page and says so', async () => {
      const api = stubPracticeApi();
      setAuthState('anonymous');
      renderPractice('/practice/white-cross/run');
      await buildCrosses();

      expect(
        await screen.findByRole('heading', { name: 'This result is not saved' }),
      ).toBeInTheDocument();
      await userEvent.click(screen.getByRole('link', { name: 'All drills' }));
      expect(await screen.findByText('Last time: 2 of 3 in one go')).toBeInTheDocument();
      expect(api.saved).toEqual([]);
    });
  });

  describe('Slow solve', () => {
    const ready = () =>
      waitFor(() => expect(button('Start the solve')).toHaveAttribute('aria-disabled', 'false'));

    it('hides the time until the solve is over and the user has answered', async () => {
      const api = stubPracticeApi();
      renderPractice('/practice/slow-solve/run');
      await ready();

      holdSpace();
      expect(await screen.findByText('Release to start')).toBeInTheDocument();
      releaseSpace(1_000);
      expect(await heading('Look ahead, not down')).toBeInTheDocument();
      expect(screen.queryByText(/\d:\d\d|\d\.\d/)).not.toBeInTheDocument();

      await act(async () => {
        holdSpace(84_450);
        releaseSpace(84_500);
      });
      expect(await heading('Did your hands ever wait?')).toHaveFocus();
      expect(screen.queryByText(/1:23/)).not.toBeInTheDocument();

      await userEvent.click(button('No, never'));
      expect(await heading('1:23.45 without a stop')).toBeInTheDocument();
      await waitFor(() =>
        expect(api.saved).toEqual([
          expect.objectContaining({
            drill: 'SLOW_SOLVE',
            attempt_count: 1,
            success_count: 1,
            average_ms: 83_450,
          }),
        ]),
      );
    });

    it('can be done with the buttons alone', async () => {
      stubPracticeApi();
      const router = renderPractice('/practice/slow-solve/run');
      await ready();

      fireEvent.click(button('Start the solve'));
      expect(await heading('Look ahead, not down')).toBeInTheDocument();
      fireEvent.click(button('The cube is solved'));
      await userEvent.click(await screen.findByRole('button', { name: 'Yes, I stopped' }));

      expect(await heading(/ with stops$/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('link', { name: 'Solve it against the clock' }));
      expect(router.state.location).toMatchObject({
        pathname: '/timer',
        state: { scramble: SCRAMBLES[0] },
      });
    });
  });

  describe('the result', () => {
    const RESULT = {
      id: 'result-9',
      drill: 'WHITE_CROSS',
      attempt_count: 1,
      success_count: 1,
      finished_at: '2026-12-25T10:00:00Z',
    };
    const finished = (userId: string) => ({
      pathname: '/practice/white-cross/result',
      state: { userId, result: RESULT, attempts: [{ moves: 'R U', succeeded: true }] },
    });

    it('is sent again after a reload, with the same id', async () => {
      const api = stubPracticeApi();
      renderPractice(finished(testUser.id));

      await waitFor(() => expect(api.saved).toEqual([RESULT]));
    });

    it('is not saved for someone else who signed in since', async () => {
      const api = stubPracticeApi();
      renderPractice(finished('someone-else'));

      expect(await heading('1 of 1 in one go')).toBeInTheDocument();
      await act(async () => {});
      expect(api.saved).toEqual([]);
    });

    it('cannot be saved into the account of the next user', async () => {
      const api = stubPracticeApi();
      api.fails = true;
      renderPractice(finished(testUser.id));
      expect(await screen.findByText('This result is not saved yet.')).toBeInTheDocument();

      api.fails = false;
      act(() => setAuthState('authenticated', { ...testUser, id: 'someone-else' }));
      expect(screen.queryByRole('button', { name: 'Save it again' })).not.toBeInTheDocument();
      await act(async () => {});
      expect(api.saved).toEqual([]);
    });

    it('leads to its drill when there is none', async () => {
      stubPracticeApi();
      const router = renderPractice('/practice/slow-solve/result');

      expect(await screen.findByRole('region', { name: 'Slow solve' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/practice/slow-solve');
    });
  });
});
