import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/features/identity';
import { setAuthState } from '@/features/identity/test/fixtures';
import { LESSON_IDS, LessonCompletionPage, LessonPage } from '@/features/learning';
import { outline, stubApi } from '@/features/learning/test/fixtures';
import { DEFAULT_TIMER_SETTINGS, type StartingPoint } from '@/features/settings';
import type { Solve } from '@/features/solving/api/types';
import { useUnsavedSolves } from '@/features/solving/model/unsavedSolves';
import {
  createTestClient,
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';
import { useAsked } from '@/features/welcome';
import { Toaster } from '@/shared/ui';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { OverviewPage } from './OverviewPage';

const MINUTE = 60_000;
/** Midday, so that the solves of the last hours are of the same day. */
const NOW = new Date(2026, 10, 11, 12);

/** Solves given oldest first, five minutes apart, the last one just now. */
const solves = (...results: (number | 'DNF')[]): Solve[] =>
  results
    .map((result, index) =>
      storedSolve(`solve-${index}`, 'session-1', {
        duration_ms: result === 'DNF' ? 5_000 : result,
        penalty: result === 'DNF' ? 'DNF' : 'NONE',
        solved_at: new Date(
          NOW.getTime() - (results.length - 1 - index) * 5 * MINUTE,
        ).toISOString(),
      }),
    )
    .reverse();

/** Answers for the courses and for the solves, each from its own stub. */
function stubApis(...learningOptions: Parameters<typeof stubApi>) {
  const learning = stubApi(...learningOptions);
  const learningFetch = globalThis.fetch;
  const solving = stubSolvingApi();
  const solvingFetch = globalThis.fetch;
  vi.stubGlobal('fetch', (...args: Parameters<typeof fetch>) =>
    /\/api\/v1\/(courses|lessons|learning)/.test(String(args[0]))
      ? learningFetch(...args)
      : solvingFetch(...args),
  );
  return { learning, solving };
}

const COURSES = { status: 200, body: { items: [outline], pagination: { total: 1 } } };
const streak = (day_count: number, includes_today: boolean) => ({
  '/learning/streak': { status: 200, body: { day_count, includes_today } },
});

function renderPage(client = createTestClient()) {
  const router = createMemoryRouter([
    { path: '/', element: <OverviewPage /> },
    { path: '/welcome', element: <h1>How fast do you solve a cube?</h1> },
    { path: '/courses/:courseId/lessons/:lessonId', element: <LessonPage /> },
    { path: '/courses/:courseId/lessons/:lessonId/complete', element: <LessonCompletionPage /> },
  ]);
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return router;
}

/** What stands beside a number, such as "Solves today". */
const number = (name: string) =>
  screen.getAllByRole('term').find((item) => item.textContent === name)?.nextElementSibling
    ?.textContent;
const link = (name: string) => screen.getByRole('link', { name });
const title = (name: string) => screen.findByRole('heading', { level: 1, name });
/** The solves of the chart, oldest first. */
const chart = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('OverviewPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    resetSolvingStores();
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
    useAsked.setState({ userId: null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('for someone who has not started', () => {
    function stubNewUser(
      starting_point: StartingPoint | null,
      ...learningOptions: Parameters<typeof stubApi>
    ) {
      const { solving } = stubApis(...learningOptions);
      solving.settings = { ...DEFAULT_TIMER_SETTINGS, starting_point };
      return solving;
    }

    it('asks once how fast they are', async () => {
      stubNewUser(null);
      const router = renderPage();

      await title('How fast do you solve a cube?');
      expect(router.state.location.pathname).toBe('/welcome');

      act(() => useAsked.setState({ userId: useAuthStore.getState().user!.id }));
      await act(() => router.navigate('/'));
      await title('Notation');
    });

    it.each<[string, () => void]>([
      ['a solve', () => (stubNewUser(null).solves = solves(58_410))],
      ['a started lesson', () => stubNewUser(null, {}, { opened: ['notation'] })],
      ['skipped the question', () => stubNewUser('SKIPPED')],
      ['answered that they cannot solve it', () => stubNewUser('CANNOT_SOLVE')],
    ])('goes on with the lessons for a user who has %s', async (_what, stub) => {
      stub();
      const router = renderPage();

      await title('Notation');
      expect(router.state.location.pathname).toBe('/');
    });

    it.each<[StartingPoint, string, string]>([
      ['ONE_MINUTE', 'Your first PLL cases', 'See the PLL cases'],
      ['THIRTY_SECONDS', 'Name all 21 PLL cases', 'Start ten questions'],
      ['TWENTY_SECONDS', 'Complete your OLL', 'See the OLL cases'],
      ['TWELVE_SECONDS', 'Ready for a solve?', 'Time a solve'],
    ])('leads with what fits the answer %s', async (point, name, action) => {
      stubNewUser(point);
      renderPage();

      await title(name);
      expect(link(action)).toBeInTheDocument();
    });

    it('leads with the lessons again once one is started', async () => {
      stubNewUser('THIRTY_SECONDS', {}, { opened: ['notation'] });
      renderPage();

      await title('Notation');
      expect(link('Continue lesson')).toBeInTheDocument();
    });
  });

  it('shows where the user left off', async () => {
    const { solving } = stubApis(streak(2, true), { completed: ['notation'], opened: ['cross'] });
    solving.solves = solves(47_300, 45_130, 48_000, 46_000, 42_810);
    renderPage();

    await title('White cross');
    expect(screen.getByText('Beginner 3×3×3').parentElement).toHaveTextContent('Lesson 2 of 3');
    expect(screen.getByRole('img', { name: '1 of 3 lessons done' })).toBeInTheDocument();
    expect(screen.getByText('Build a white cross.')).toBeInTheDocument();
    expect(link('Continue lesson')).toHaveAttribute('href', '/courses/course-1/lessons/cross');
    expect(screen.getByRole('link', { name: /Time a solve/ })).toHaveAttribute('href', '/timer');
    expect(link('Browse course')).toHaveAttribute('href', '/courses/course-1');

    expect(number('Best single')).toBe('New today42.81');
    expect(number('Best average of 5')).toBe('46.14');
    expect(number('Best average of 12')).toBe('after 12 solves');
    expect(number('Solves today')).toBe('5');
    expect(number('Days in a row')).toBe('2');
  });

  it('shows the last twelve solves, the best of them and their average', async () => {
    const { solving } = stubApis();
    solving.solves = solves(
      ...([30_000, 40_000, 'DNF', 44_000, 45_000, 46_000, 47_000] as const),
      ...([48_000, 42_810, 50_000, 51_000, 52_000, 43_000] as const),
    );
    renderPage();
    await title('Notation');

    // The solve before them was faster, and does not count here.
    expect(chart('Last 12 solves')).toEqual([
      ...['40.00, the best', 'DNF', '44.00', '45.00', '46.00', '47.00'],
      ...['48.00', '42.81', '50.00', '51.00', '52.00', '43.00'],
    ]);
    expect(screen.getByRole('link', { name: '40.00, the best' })).toHaveAttribute(
      'href',
      `/statistics/history/${solving.solves.find(({ duration_ms }) => duration_ms === 40_000)?.id}`,
    );
    expect(screen.getByText(/your average of/)).toHaveTextContent('12, 46.88.');
    expect(screen.getByRole('link', { name: /^Solve history/ })).toHaveAttribute(
      'href',
      '/statistics/history',
    );
  });

  it('keeps to the session of the newest solve, because an average does', async () => {
    const { solving } = stubApis();
    solving.sessions.push(session('session-2', 'Session 2'));
    solving.solves = solves(40_000, 41_000, 42_000).map((solve, index) =>
      index === 1 ? { ...solve, session_id: 'session-2' } : solve,
    );
    renderPage();
    await title('Notation');

    expect(chart('Last 2 solves')).toEqual(['40.00, the best', '42.00']);
    expect(
      screen.getByText('Your first average of 12 comes after 10 more solves.'),
    ).toBeInTheDocument();
    expect(number('Solves today')).toBe('3');
  });

  it('is about the cube that was solved last', async () => {
    const { solving } = stubApis();
    solving.sessions.push(session('big', 'Big', 'CUBE_4'));
    solving.solves = solves(20_000, 90_000, 95_000).map((solve) =>
      solve.duration_ms > 60_000 ? { ...solve, session_id: 'big' } : solve,
    );
    renderPage();
    await title('Notation');

    expect(chart('Last 2 solves with the 4×4×4')).toEqual(['1:30.00, the best', '1:35.00']);
    expect(screen.getByRole('heading', { name: 'Your 4×4×4 numbers' })).toBeInTheDocument();
    expect(number('Best single')).toMatch(/1:30\.00$/);
    // Of every cube.
    expect(number('Solves today')).toBe('3');
    expect(screen.getByRole('link', { name: /^Solve history/ })).toHaveAttribute(
      'href',
      '/statistics/history?cube=4x4x4',
    );
  });

  it('shows no last solves while their cube is not known', async () => {
    const { solving } = stubApis();
    solving.solves = solves(40_000, 42_000);
    solving.failures = { 'GET /solve-sessions': { status: 503 } };
    renderPage();
    await title('Notation');

    expect(screen.getByText('Your last solves could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Last solves' })).toBeInTheDocument();
  });

  it('has no best solve and no average when none has a time', async () => {
    const { solving } = stubApis();
    solving.solves = solves(...Array.from({ length: 12 }, () => 'DNF' as const));
    renderPage();
    await title('Notation');

    expect(chart('Last 12 solves')).toEqual(Array(12).fill('DNF'));
    expect(screen.getByText(/^No average of the last 12/)).toBeInTheDocument();
    expect(number('Best single')).toBe('–');
    expect(number('Best average of 5')).toBe('DNF');
  });

  it('counts only the solves of the local day', async () => {
    const { solving } = stubApis();
    const midnight = new Date(2026, 10, 11).getTime();
    solving.solves = [midnight + 24 * 60 * MINUTE, midnight, midnight - 1].map((time, index) =>
      storedSolve(`solve-${index}`, 'session-1', { solved_at: new Date(time).toISOString() }),
    );
    renderPage();
    await title('Notation');

    expect(number('Solves today')).toBe('1');
  });

  it('suggests practice only from the lessons that the user knows', async () => {
    const ids = [LESSON_IDS.notation, LESSON_IDS.whiteCross, LESSON_IDS.firstLayerCorners];
    const { learning } = stubApis();
    const progress = {
      course_id: 'course-1',
      lesson_count: 3,
      completed_lesson_count: 1,
      next_lesson_id: 'cross',
      lessons: ids.map((lesson_id, index) => ({
        lesson_id,
        status: ['COMPLETED', 'IN_PROGRESS', 'NOT_STARTED'][index],
        started_at: null,
        completed_at: null,
        is_locked: index === 2,
      })),
    };
    learning.answers['/learning/progress'] = { status: 200, body: { items: [progress] } };
    renderPage();
    await title('White cross');

    const practice = within(screen.getByRole('region', { name: 'Practice from your lessons' }));
    expect(practice.getAllByRole('heading', { level: 3 }).map((item) => item.textContent)).toEqual([
      'White cross, three times',
      "R U R' U', six times",
    ]);
    expect(link('Open the drill: White cross, three times')).toHaveAttribute(
      'href',
      '/practice/white-cross',
    );
    expect(link("Open the lesson: R U R' U', six times")).toHaveAttribute(
      'href',
      `/courses/course-1/lessons/${LESSON_IDS.notation}`,
    );
  });

  it('shows a lesson completed since the last visit', async () => {
    const { learning } = stubApis({}, { completed: ['notation'], opened: ['cross'] });
    // Nothing is loaded again only because the page is opened again.
    const router = renderPage(
      new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }),
    );
    await userEvent.click(await screen.findByRole('link', { name: 'Continue lesson' }));

    Object.assign(learning.answers, streak(1, true));
    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));
    await screen.findByRole('heading', { name: 'Lesson 2 is done' });
    await act(() => router.navigate('/'));

    await title('First-layer corners');
    expect(link('Start lesson 3')).toHaveAttribute('href', '/courses/course-1/lessons/corners');
    await waitFor(() => expect(number('Days in a row')).toBe('1'));
  });

  it('starts a new day at midnight while the page is open', async () => {
    vi.useRealTimers();
    vi.useFakeTimers({
      now: new Date(2026, 10, 11, 23, 59, 50),
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });
    const { learning, solving } = stubApis(streak(1, true), { completed: ['notation'] });
    solving.solves = solves(42_810);
    renderPage();
    await title('White cross');
    expect(number('Solves today')).toBe('1');
    expect(number('Best single')).toBe('New today42.81');

    Object.assign(learning.answers, streak(0, false));
    await act(() => vi.advanceTimersByTimeAsync(15_000));

    await waitFor(() => expect(number('Solves today')).toBe('0'));
    await waitFor(() => expect(number('Days in a row')).toBe('0'));
    expect(number('Best single')).toBe('42.81');
  });

  it('opens the course of the lesson that it shows', async () => {
    const f2l = {
      id: 'section-3',
      course_id: 'course-2',
      title: 'F2L',
      description: null,
      position: 1,
      lessons: [{ id: 'f2l', title: 'First pair', position: 1 }],
    };
    const second = {
      ...outline,
      id: 'course-2',
      title: 'CFOP',
      position: 2,
      lesson_count: 1,
      sections: [f2l],
    };
    const progress = {
      course_id: 'course-2',
      lesson_count: 1,
      completed_lesson_count: 0,
      next_lesson_id: 'f2l',
      lessons: [
        {
          lesson_id: 'f2l',
          status: 'IN_PROGRESS',
          started_at: '2026-11-10T10:00:00',
          completed_at: null,
          is_locked: false,
        },
      ],
    };
    stubApis({
      '/courses': { status: 200, body: { items: [outline, second], pagination: { total: 2 } } },
      '/learning/progress': { status: 200, body: { items: [progress] } },
    });
    renderPage();

    await title('First pair');
    expect(link('Continue lesson')).toHaveAttribute('href', '/courses/course-2/lessons/f2l');
    expect(link('Browse course')).toHaveAttribute('href', '/courses/course-2');
  });

  it('has one link to the course when the progress cannot be loaded', async () => {
    stubApis({ '/learning/progress': { status: 404 } });
    renderPage();

    await title('Beginner 3×3×3');
    expect(link('Open the course')).toHaveAttribute('href', '/courses/course-1');
    expect(screen.queryByRole('link', { name: 'Browse course' })).not.toBeInTheDocument();
  });

  it('leads to the timer when every lesson is completed', async () => {
    stubApis(streak(3, true), { completed: ['notation', 'cross', 'corners'] });
    renderPage();

    await title('Every lesson is done');
    expect(screen.getByText('Beginner 3×3×3').parentElement).toHaveTextContent('3 of 3 done');
    expect(link('Time a solve')).toHaveAttribute('href', '/timer');
    expect(screen.getByRole('link', { name: /^See the course/ })).toHaveAttribute(
      'href',
      '/courses/course-1',
    );
    // "See the course" leads there already.
    expect(screen.queryByRole('link', { name: 'Browse course' })).not.toBeInTheDocument();
    expect(number('Days in a row')).toBe('3');
  });

  it('shows a new user how to begin', async () => {
    stubApis();
    renderPage();

    await title('Notation');
    expect(link('Start lesson 1')).toHaveAttribute('href', '/courses/course-1/lessons/notation');
    expect(link('Browse course')).toHaveAttribute('href', '/courses/course-1');
    expect(screen.getByRole('heading', { name: 'No solves yet' })).toBeInTheDocument();
    expect(link('Open the timer')).toHaveAttribute('href', '/timer');
    expect(number('Best single')).toBe('–');
    expect(number('Best average of 5')).toBe('after 5 solves');
    expect(number('Solves today')).toBeUndefined();
    expect(screen.queryByRole('region', { name: /^Practice/ })).not.toBeInTheDocument();
  });

  it('offers the timer when there are no courses', async () => {
    stubApis({ '/courses': { status: 200, body: { items: [], pagination: { total: 0 } } } });
    renderPage();

    await title('Ready for a solve?');
    expect(link('Time a solve')).toHaveAttribute('href', '/timer');
  });

  it('says when solves are not saved yet', async () => {
    stubApis();
    renderPage();
    await title('Notation');
    const solve = {
      ...storedSolve('late', 'session-1'),
      user_id: useAuthStore.getState().user!.id,
    };
    act(() => useUnsavedSolves.setState({ solves: [solve] }));

    expect(await screen.findByText('1 solve is not saved yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save again' })).toBeInTheDocument();
  });

  it('keeps the rest of the page when a part cannot be loaded, and loads it again', async () => {
    const { learning, solving } = stubApis(
      { '/learning/streak': { status: 422 } },
      { completed: ['notation'] },
    );
    solving.solves = solves(42_810);
    solving.failures['GET /solves'] = { status: 404 };
    renderPage();

    await title('White cross');
    expect(
      await screen.findByText('Some of your activity could not be loaded'),
    ).toBeInTheDocument();
    expect(screen.getByText('Your last solves could not be loaded.')).toBeInTheDocument();
    expect(number('Best single')).toBe('New today42.81');
    expect(number('Days in a row')).toBe('–');

    Object.assign(learning.answers, streak(1, true));
    solving.failures = {};
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(number('Days in a row')).toBe('1'));
    expect(chart('Your last solve')).toEqual(['42.81, the best']);
    expect(screen.queryByText('Some of your activity could not be loaded')).not.toBeInTheDocument();
  });

  it('keeps the numbers while the courses load again', async () => {
    const { learning, solving } = stubApis({ '/courses': { status: 404 } });
    solving.solves = solves(42_810);
    renderPage();
    await title('Your lessons did not load');

    learning.answers['/courses'] = 'pending';
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Loading your lessons')).toBeInTheDocument();
    expect(number('Best single')).toBe('New today42.81');
  });

  it('still opens the course when the progress cannot be loaded', async () => {
    stubApis({ '/learning/progress': { status: 404 } }, { completed: ['notation'] });
    renderPage();

    await title('Beginner 3×3×3');
    expect(link('Open the course')).toHaveAttribute('href', '/courses/course-1');
    expect(screen.queryByText('Every lesson is done')).not.toBeInTheDocument();
  });

  it('shows an error when nothing can be loaded, and tries again', async () => {
    const { learning, solving } = stubApis({
      '/courses': 'network-error',
      '/learning/streak': 'network-error',
    });
    solving.failures = {
      'GET /solves': 'network-error',
      'GET /statistics/times': 'network-error',
      'GET /progression/goals': 'network-error',
    };
    renderPage();
    await title('Your overview did not load');
    expect(screen.queryByText('Some of your activity could not be loaded')).not.toBeInTheDocument();

    learning.answers['/courses'] = COURSES;
    Object.assign(learning.answers, streak(0, false));
    solving.failures = {};
    solving.solves = solves(42_810);
    await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

    await title('Notation');
    expect(chart('Your last solve')).toEqual(['42.81, the best']);
  });
});
