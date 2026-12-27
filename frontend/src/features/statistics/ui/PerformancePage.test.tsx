import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState, testUser } from '@/features/identity/test/fixtures';
import { premiumAnswers } from '@/features/premium/test/fixtures';
import { addUnsavedSolve } from '@/features/solving/model/unsavedSolves';
import {
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';

import { useHiddenLines } from '../model/hiddenLines';
import { renderStatistics, solvesOf } from '../test/fixtures';

const title = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
/** What the list of best times says, without the words for screen readers. */
const rows = (name: string | RegExp = /^Best times/) =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);
/** Twelve solves, each a second faster than the one before. */
const twelve = Array.from({ length: 12 }, (_, index) => 32_000 - index * 1_000);

describe('PerformancePage', () => {
  beforeEach(() => {
    // Dates of the same year are written without it.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:00:00') });
    resetSolvingStores();
    useHiddenLines.setState({ hidden: [] });
    setAuthState('authenticated');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('with few solves', () => {
    it('counts the solves that are missing for the next average', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([95_000, 94_000, 93_520, 92_660]);
      renderStatistics();

      expect(await title('One more solve for your first average of 5')).toBeInTheDocument();
      expect(screen.getByText('Your last solve was your fastest so far: 1:32.66.')).toBeVisible();
      expect(rows()).toEqual([
        'Single1:32.66Your fastest solve',
        'Mo31:33.39Three solves in a row',
        'Ao5one more solve',
        'Ao128 more solves',
        'Ao2521 more solves',
        'Ao5046 more solves',
        'Ao10096 more solves',
      ]);
      expect(screen.getByRole('link', { name: 'Your fastest solve' })).toHaveAttribute(
        'href',
        '/statistics/history/main-4',
      );
      expect(screen.getByRole('link', { name: 'Three solves in a row' })).toHaveAttribute(
        'href',
        '/statistics/mo3',
      );
    });

    it('counts within one session, as an average never has solves of two', async () => {
      const api = stubSolvingApi([session('main', 'Session 1'), session('other', 'Evenings')]);
      api.solves = [...solvesOf([20_000, 19_000], 'main'), ...solvesOf([22_000], 'other')];
      renderStatistics();

      expect(await title('One more solve for your first mean of 3')).toBeInTheDocument();
      expect(
        screen.getByText(
          /An average takes its solves from one session, and Session 1 has the most/,
        ),
      ).toBeInTheDocument();
    });

    it('starts empty', async () => {
      stubSolvingApi([session('main', 'Session 1')]);
      renderStatistics();

      expect(await title('No solves yet')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open timer' })).toHaveAttribute('href', '/timer');
      expect(rows()[0]).toBe('Singleone more solve');
    });

    it('says so when every solve is a DNF', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(['DNF']);
      renderStatistics();

      expect(await screen.findByText(/^So far every solve is a DNF/)).toBeInTheDocument();
      expect(rows()[0]).toBe('SingleDNFNo solve with a time yet');
    });
  });

  describe('with an average of 12', () => {
    it('says how much faster it became, and the numbers behind that', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([...twelve, 20_000, 'DNF', 19_000]);
      renderStatistics();

      // From 21 to 32 seconds, without the fastest and the slowest, to a lower one.
      expect(await title(/^\d(\.\d)? seconds faster since 11\sNovember$/)).toBeInTheDocument();
      expect(screen.getByText(/^Your average of 12 went from 26\.50 to /)).toBeInTheDocument();
      const [best, mean] = screen.getAllByRole('term').map((term) => term.parentElement);
      expect(best).toHaveTextContent('Personal best19.00');
      expect(mean).toHaveTextContent('Mean of 14 solves25.50');
      expect(screen.getByRole('img', { name: /^Your times from 11 Nov/ })).toHaveAccessibleName(
        /the fastest 19\.00\. The average of 12 is now /,
      );
    });

    it('lists the best times with their day, the newest and a way to the solves', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([...twelve, 30_000]);
      renderStatistics();
      await title(/since 11\sNovember/);

      expect(rows()[0]).toMatch(/^Single21\.0011 November.*now 30\.00/);
      expect(rows()[1]).toMatch(/^Mo322\.0011 November.*now 24\.33/);
      expect(rows().at(-1)).toBe('Ao10087 more solves to go');
      expect(screen.getByRole('link', { name: /See solves.*of the best Ao5/ })).toHaveAttribute(
        'href',
        '/statistics/ao5',
      );
      expect(screen.getByRole('link', { name: /See solve.*of the best Single/ })).toHaveAttribute(
        'href',
        '/statistics/history/main-12',
      );
    });

    it('shows where the times land', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(twelve);
      renderStatistics();
      await title('Your first average of 12');

      const piles = within(screen.getByRole('region', { name: 'Where your times land' }));
      for (const pile of ['20 to 25: 4 solves', '25 to 30: 5 solves', '30 to 35: 3 solves']) {
        expect(piles.getByText(pile)).toBeInTheDocument();
      }
      expect(screen.getByText('One sticker is one solve, in steps of five seconds.')).toBeVisible();
    });

    it('says how many solves a sticker of the chart stands for', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(Array.from({ length: 450 }, (_, index) => 30_000 - index * 10));
      renderStatistics();

      expect(await screen.findByText(/A sticker is the mean of up to 5 solves\./)).toBeVisible();
      expect(screen.getByText('One sticker is up to 50 solves, in steps of five seconds.'));
    });

    it('shows a line for every average with a time and for the mean', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([...twelve, 20_000, 19_000]);
      renderStatistics();
      await title(/since 11\sNovember/);

      const lines = within(screen.getByRole('group', { name: 'Lines in the chart' }));
      const boxes = lines.getAllByRole('checkbox');
      // There are too few solves for an average of 25.
      expect(boxes.map((box) => box.closest('label')?.textContent)).toEqual([
        expect.stringMatching(/^Mo3\d/),
        expect.stringMatching(/^Ao5\d/),
        expect.stringMatching(/^Ao12\d/),
        expect.stringMatching(/^Mean\d/),
      ]);
      for (const box of boxes) expect(box).toBeChecked();
    });

    it('shows the values of a day until Escape', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([...twelve, 20_000, 19_000]);
      renderStatistics();
      await title(/since 11\sNovember/);
      const lines = within(screen.getByRole('group', { name: 'Lines in the chart' }));
      expect(lines.getByText('Latest')).toBeInTheDocument();

      fireEvent.pointerMove(screen.getByRole('img', { name: /^Your times from/ }));
      expect(lines.queryByText('Latest')).not.toBeInTheDocument();

      await userEvent.keyboard('{Escape}');
      expect(lines.getByText('Latest')).toBeInTheDocument();
    });

    it('hides a line and remembers that', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([...twelve, 20_000]);
      renderStatistics();
      const line = () =>
        document.querySelector('path[stroke="var(--average-ao5)"]')!.getAttribute('class');
      const box = () => screen.findByRole('checkbox', { name: /^Ao5/ });

      expect(await box()).toBeChecked();
      expect(line()).not.toMatch(/hidden/);
      await userEvent.click(await box());
      expect(line()).toMatch(/hidden/);
      expect(localStorage.getItem('cubiland-hidden-lines')).toContain('ao5');
      cleanup();
      renderStatistics();

      expect(await box()).not.toBeChecked();
      expect(line()).toMatch(/hidden/);
      await userEvent.click(await box());
      expect(line()).not.toMatch(/hidden/);
    });

    it('leaves a gap in the line and a cross where a DNF is', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([...twelve, 'DNF', 'DNF', ...twelve]);
      renderStatistics();

      const chart = await screen.findByRole('img', { name: /^Your times/ });
      const paths = [...chart.querySelectorAll('path')].map((path) => path.getAttribute('d')!);
      expect(paths.filter((d) => d.includes('l8 8'))).toHaveLength(2);
      expect(paths.at(-1)?.match(/M/g)).toHaveLength(2);
    });
  });

  it.each([
    ['SECONDS', '12'],
    ['MILLISECONDS', '12.459'],
  ] as const)('shows every time in %s when the user wants that', async (time_precision, time) => {
    const api = stubSolvingApi([session('main', 'Session 1')]);
    api.settings = { ...api.settings, time_precision };
    api.solves = solvesOf(Array<number>(12).fill(12_459));
    renderStatistics();
    await title('Your first average of 12');

    await waitFor(() => expect(rows()[0]).toMatch(new RegExp(`^Single${time}11 Nov`)));
    expect(screen.getAllByText(time, { selector: 'dd' })).toHaveLength(2);
  });

  describe('the months', () => {
    /** Twelve solves for each month back from the present one, with these times. */
    function stubMonths(...times: number[]) {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = times.flatMap((time, back) =>
        solvesOf(Array<number>(12).fill(time)).map((solve, index) => ({
          ...solve,
          id: `${back}-${index}`,
          solved_at: new Date(Date.UTC(2026, 10 - back, 5, 10, 60 - index)).toISOString(),
        })),
      );
      return api;
    }
    const months = async () =>
      within(await screen.findByRole('region', { name: 'Month by month' }));
    const cells = (table: Awaited<ReturnType<typeof months>>) =>
      table
        .getAllByRole('row')
        .slice(1)
        .map((row) => [...row.children].map((cell) => cell.textContent));

    it('are compared with each other', async () => {
      stubMonths(20_000, 22_500, 21_500);
      renderStatistics();

      const table = await months();
      expect(table.getByText('November is 1.5 seconds faster than September.')).toBeInTheDocument();
      expect(cells(table)).toEqual([
        ['NovemberNov', '20.00', '', '2.50 faster−2.50', '20.00', '12'],
        ['OctoberOct', '22.50', '', '1.00 slower+1.00', '22.50', '12'],
        ['SeptemberSept', '21.50', '', '', '21.50', '12'],
      ]);
      expect(table.queryByRole('button')).not.toBeInTheDocument();
    });

    it('are those of a year until the user asks for the others', async () => {
      stubMonths(...Array.from({ length: 14 }, (_, back) => 20_000 + back * 100));
      renderStatistics();

      const table = await months();
      expect(cells(table)).toHaveLength(12);
      await userEvent.click(table.getByRole('button', { name: 'Show all 14 months' }));
      expect(cells(table)).toHaveLength(14);
      expect(cells(table).at(-1)?.[0]).toBe('October 2025Oct 2025');
    });

    it('lead to Premium for someone who would need it for them', async () => {
      const api = stubMonths(20_000, 22_500);
      const answers = premiumAnswers(null);
      const solving = fetch;
      const asked: string[] = [];
      vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
        const path = String(input).replace(/^.*\/api\/v1|\?.*$/g, '');
        asked.push(path);
        const answer = answers[path as keyof typeof answers];
        return answer
          ? Promise.resolve(jsonResponse(answer.status, answer.body))
          : solving(input, init);
      });
      renderStatistics();

      const section = await months();
      expect(section.getByRole('link', { name: 'Premium' })).toHaveAttribute('href', '/premium');
      expect(section.queryByRole('table')).not.toBeInTheDocument();
      expect(api.solves).not.toHaveLength(0);
      expect(asked).not.toContain('/statistics/months');
    });

    it('are not there while there is only one', async () => {
      stubMonths(20_000);
      renderStatistics();
      await screen.findByRole('heading', { name: 'Best times' });

      expect(screen.queryByText('Month by month')).not.toBeInTheDocument();
    });
  });

  describe('the steps', () => {
    it('have their share of the time, and the best time of each', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(twelve);
      Object.assign(api.solves[0]!, { duration_ms: 20_000, step_ends_ms: [2_000, 14_000] });
      Object.assign(api.solves[1]!, { duration_ms: 20_000, step_ends_ms: [4_000, 14_000] });
      renderStatistics();

      const steps = within(await screen.findByRole('region', { name: 'How long each step takes' }));
      expect(steps.getByText(/^The means of the last 2 solves/)).toBeInTheDocument();
      expect(steps.getAllByRole('listitem').map((step) => step.textContent)).toEqual([
        'Cross3.0015%best 2.00',
        'F2L11.0055%best 10.00',
        'Last layer6.0030%best 6.00',
      ]);
    });

    it('are not there when no solve was timed in steps', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(twelve);
      renderStatistics();
      await title('Your first average of 12');

      expect(screen.queryByText('How long each step takes')).not.toBeInTheDocument();
    });
  });

  describe('of one session', () => {
    function stubTwoSessions() {
      const api = stubSolvingApi([session('evenings', 'Evenings'), session('main', 'Session 1')]);
      api.solves = [...solvesOf(twelve, 'evenings'), ...solvesOf([12_000, 13_000], 'main')];
      return api;
    }

    it('is chosen above the page and kept in the address', async () => {
      stubTwoSessions();
      const { address } = renderStatistics();
      await screen.findByRole('heading', { name: 'Best times' });

      await userEvent.click(screen.getByRole('button', { name: 'Evenings' }));

      expect(
        await screen.findByRole('heading', { name: 'Best times in this session' }),
      ).toBeInTheDocument();
      expect(address()).toBe('/statistics?session=evenings');
      expect(screen.getByRole('button', { name: 'Evenings' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      // The personal best is in the other session.
      await waitFor(() =>
        expect(screen.getAllByRole('term')[0]).toHaveTextContent('Best in this session'),
      );
      expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute(
        'href',
        '/statistics/history?session=evenings',
      );
      expect(screen.getByRole('link', { name: /best Ao5/ })).toHaveAttribute(
        'href',
        '/statistics/ao5?session=evenings',
      );

      await userEvent.click(screen.getByRole('button', { name: /^All/ }));
      expect(address()).toBe('/statistics');
    });

    it('takes the place of the one before when all of it is there', async () => {
      const api = stubTwoSessions();
      renderStatistics();
      await screen.findByRole('heading', { name: 'Best times' });
      expect(rows()[0]).toMatch(/^Single12\.00/);
      const release = api.hold('GET /statistics/overview');

      await userEvent.click(screen.getByRole('button', { name: 'Evenings' }));
      await waitFor(() =>
        expect(
          api.requests.filter(({ request }) => request === 'GET /statistics/times'),
        ).toHaveLength(2),
      );

      expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByRole('heading', { name: 'Best times' })).toBeInTheDocument();
      expect(rows()[0]).toMatch(/^Single12\.00/);
      expect(screen.getByRole('link', { name: /See solve.*of the best Single/ })).toHaveAttribute(
        'href',
        '/statistics/history/main-1',
      );

      release();
      expect(
        await screen.findByRole('heading', { name: 'Best times in this session' }),
      ).toBeInTheDocument();
      expect(rows()[0]).toMatch(/^Single21\.00/);
      expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    });

    it('is that of all sessions when it was deleted', async () => {
      stubTwoSessions();
      renderStatistics('/statistics?session=gone');

      expect(await title('Your first average of 12')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Best times' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');
    });

    it('can be one of a menu when there are many', async () => {
      stubSolvingApi(
        ['Evenings', 'School breaks', 'Holidays', 'One-handed'].map((name) =>
          session(name.toLowerCase(), name),
        ),
      );
      const { address } = renderStatistics();
      const filters = within(await screen.findByRole('group', { name: 'Session' }));
      expect(filters.queryByRole('button', { name: 'One-handed' })).not.toBeInTheDocument();

      await userEvent.click(filters.getByRole('button', { name: '2 more' }));
      await userEvent.click(filters.getByRole('button', { name: /One-handed/ }));

      expect(address()).toBe('/statistics?session=one-handed');
      // It stands beside the others now, and one of them is in the menu.
      expect(filters.getByRole('button', { name: 'One-handed' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      const more = filters.getByRole('button', { name: '2 more' });
      expect(more).toHaveAttribute('aria-expanded', 'false');
      expect(more).toHaveFocus();
    });
  });

  describe('loading', () => {
    it('says that it loads', () => {
      const api = stubSolvingApi();
      api.failures['GET /statistics/trends'] = 'pending';
      renderStatistics();

      expect(screen.getByRole('status')).toHaveTextContent('Loading your statistics');
    });

    it('can be tried again when it failed', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(twelve);
      api.failures['GET /statistics/trends'] = { status: 500 };
      renderStatistics();
      expect(await title('Your statistics did not load')).toBeInTheDocument();

      delete api.failures['GET /statistics/trends'];
      await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

      expect(await title('Your first average of 12')).toBeInTheDocument();
    });

    it('keeps the numbers when they could not be updated, and says so', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(twelve);
      const { client } = renderStatistics();
      await title('Your first average of 12');

      api.failures['GET /statistics/overview'] = 'network-error';
      await client.invalidateQueries({ queryKey: ['statistics'] });

      expect(await screen.findByText('Your statistics could not be updated')).toBeInTheDocument();
      expect(await title('Your first average of 12')).toBeInTheDocument();
      delete api.failures['GET /statistics/overview'];
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() =>
        expect(screen.queryByText('Your statistics could not be updated')).not.toBeInTheDocument(),
      );
    });

    it('says which solves are missing because they are not saved', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      addUnsavedSolve({ ...storedSolve('waiting', 'main'), user_id: testUser.id });
      renderStatistics();
      expect(await screen.findByText('1 solve is not saved yet')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Save again' }));

      await waitFor(() => expect(api.solves).toHaveLength(1));
      await waitFor(() =>
        expect(screen.queryByText('1 solve is not saved yet')).not.toBeInTheDocument(),
      );
    });
  });
});
