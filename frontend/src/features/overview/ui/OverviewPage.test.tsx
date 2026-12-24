import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { LessonCompletionPage, LessonPage } from '@/features/learning';
import { course, stubApi } from '@/features/learning/test/fixtures';
import type { Solve } from '@/features/solving/api/types';
import { useUnsavedSolves } from '@/features/solving/model/unsavedSolves';
import {
  createTestClient,
  resetSolvingStores,
  storedSolve,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';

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

const COURSES = { status: 200, body: { items: [course], pagination: { total: 1 } } };
const streak = (day_count: number, includes_today: boolean) => ({
  '/learning/streak': { status: 200, body: { day_count, includes_today } },
});

function LoginPage() {
  return <p>Sign in, then {(useLocation().state as { from: string }).from}</p>;
}

function renderPage(client = createTestClient()) {
  const router = createMemoryRouter([
    { path: '/', element: <OverviewPage /> },
    { path: '/login', element: <LoginPage /> },
    { path: '/courses/:courseId/lessons/:lessonId', element: <LessonPage /> },
    { path: '/courses/:courseId/lessons/:lessonId/complete', element: <LessonCompletionPage /> },
  ]);
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

/** Value and caption of a number, such as "Solves today". */
function stat(name: string): (string | null)[] {
  const term = screen.getAllByRole('term').find((item) => item.textContent === name);
  return [...term!.parentElement!.children].slice(1).map((item) => item.textContent);
}
const learningCard = () =>
  screen.getByRole('heading', { level: 2, name: /learn|course/i }).closest('section')!;
const link = (name: string) => screen.getByRole('link', { name });

describe('OverviewPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows where the user left off', async () => {
    const { solving } = stubApis(streak(2, true), { completed: ['notation'], opened: ['cross'] });
    solving.solves = solves(47_300, 45_130, 48_000, 46_000, 42_810);
    renderPage();

    await screen.findByRole('heading', { name: 'Continue learning' });
    expect(learningCard()).toHaveTextContent('Beginner 3×3×3');
    expect(learningCard()).toHaveTextContent('Lesson 02 · In progress');
    expect(learningCard()).toHaveTextContent('1 / 3 lessons');
    expect(link('Resume course')).toHaveAttribute('href', '/courses/course-1/lessons/cross');
    expect(link('View course')).toHaveAttribute('href', '/courses/course-1');
    expect(link('Open timer')).toHaveAttribute('href', '/timer');

    expect(stat('Best single')).toEqual(['42.81 s', '11 Nov · 12:00']);
    expect(stat('Best Ao5')).toEqual(['46.14 s', '11 Nov · 12:00']);
    expect(stat('Solves today')).toEqual(['5', 'Keep the session going']);
    expect(stat('Learning streak')).toEqual(['2 days', 'Lesson 02 next']);
  });

  it('lists the three newest solves and marks the personal best', async () => {
    const { solving } = stubApis();
    solving.solves = solves(50_000, 42_810, 'DNF', 47_300);
    renderPage();

    const rows = within(await screen.findByRole('table', { name: 'Recent solves' }))
      .getAllByRole('row')
      .slice(1);
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['11 Nov · 12:00', '47.30'],
      ['11 Nov · 11:55', 'DNF'],
      ['11 Nov · 11:50', 'PB42.81'],
    ]);
    expect(within(rows[0]!).getByRole('link')).toHaveAttribute(
      'href',
      '/timer/history/solve-3?session=all',
    );
    expect(link('Open solve history')).toHaveAttribute('href', '/timer/history?session=all');
  });

  it('counts only the solves of the local day', async () => {
    const { solving } = stubApis();
    const midnight = new Date(2026, 10, 11).getTime();
    solving.solves = [midnight + 24 * 60 * MINUTE, midnight, midnight - 1].map((time, index) =>
      storedSolve(`solve-${index}`, 'session-1', { solved_at: new Date(time).toISOString() }),
    );
    renderPage();
    await screen.findByRole('table');

    expect(stat('Solves today')).toEqual(['1', 'Keep the session going']);
  });

  it.each([
    ['nothing yet', 0, false, [], ['0 days', 'Lesson 02 next']],
    ['a day that is not over', 1, false, [], ['1 day', 'Start lesson 02 today to keep it']],
    ['an open lesson', 3, false, ['cross'], ['3 days', 'Complete lesson 02 today to keep it']],
  ])('says how to go on with a streak: %s', async (_, days, includesToday, opened, expected) => {
    stubApis(streak(days, includesToday), { completed: ['notation'], opened });
    renderPage();
    await screen.findByRole('heading', { name: 'Continue learning' });

    expect(stat('Learning streak')).toEqual(expected);
  });

  it('shows a lesson completed since the last visit', async () => {
    const { learning } = stubApis({}, { completed: ['notation'], opened: ['cross'] });
    // Nothing is loaded again only because the page is opened again.
    const router = renderPage(
      new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } }),
    );
    await userEvent.click(await screen.findByRole('link', { name: 'Resume course' }));

    learning.answers['/learning/streak'] = {
      status: 200,
      body: { day_count: 1, includes_today: true },
    };
    await userEvent.click(await screen.findByRole('button', { name: 'Complete lesson' }));
    await screen.findByRole('heading', { name: 'Lesson 2 is done' });
    await act(() => router.navigate('/'));

    expect(await screen.findByText('2 / 3 lessons')).toBeInTheDocument();
    await waitFor(() => expect(stat('Learning streak')).toEqual(['1 day', 'Lesson 03 next']));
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
    await screen.findByRole('table');
    expect(stat('Solves today')[0]).toBe('1');

    Object.assign(learning.answers, streak(1, false));
    await act(() => vi.advanceTimersByTimeAsync(15_000));

    await waitFor(() => expect(stat('Solves today')[0]).toBe('0'));
    await waitFor(() =>
      expect(stat('Learning streak')).toEqual(['1 day', 'Start lesson 02 today to keep it']),
    );
  });

  it('does not lead from an average of DNFs to a page without results', async () => {
    const { solving } = stubApis();
    solving.solves = solves('DNF', 'DNF', 'DNF', 'DNF', 'DNF');
    renderPage();
    await screen.findByRole('table');

    expect(stat('Best Ao5')).toEqual(['DNF', '11 Nov · 12:00']);
    const links = screen.getAllByRole('link').map((item) => item.getAttribute('href'));
    expect(links).not.toContain('/statistics/ao5');
  });

  it('offers the first course when the user has only solves', async () => {
    const { solving } = stubApis();
    solving.solves = solves('DNF');
    renderPage();

    await screen.findByRole('heading', { name: 'Start learning' });
    expect(learningCard()).toHaveTextContent('3 lessons · from Notation to First-layer corners');
    expect(link('Start course')).toHaveAttribute('href', '/courses/course-1/lessons/notation');
    expect(link('Browse courses')).toHaveAttribute('href', '/courses');
    expect(stat('Best single')).toEqual(['—', 'Only DNFs so far']);
    expect(stat('Best Ao5')).toEqual(['—', 'Needs 5 solves in one session']);
  });

  it('says when every lesson is completed', async () => {
    stubApis(streak(3, true), { completed: ['notation', 'cross', 'corners'] });
    renderPage();

    await screen.findByRole('heading', { name: 'Course completed' });
    expect(learningCard()).toHaveTextContent('3 / 3 lessons');
    expect(screen.queryByRole('link', { name: 'Resume course' })).not.toBeInTheDocument();
    expect(stat('Learning streak')).toEqual(['3 days', 'Every lesson completed']);
    expect(stat('Solves today')).toEqual(['0', 'No solves yet today']);
    expect(screen.getByText('Solves you save will appear here.')).toBeInTheDocument();
  });

  it('shows a new user the two ways to begin', async () => {
    stubApis();
    renderPage();

    expect(
      await screen.findByText(
        'No learning progress or solves yet. Start a course or open the timer.',
      ),
    ).toBeInTheDocument();
    expect(link('Browse courses')).toHaveAttribute('href', '/courses');
    expect(link('Open timer')).toHaveAttribute('href', '/timer');
    expect(screen.queryByRole('term')).not.toBeInTheDocument();
  });

  it('says when solves are not saved yet', async () => {
    stubApis();
    setAuthState('authenticated');
    renderPage();
    await screen.findByText(/No learning progress/);
    const { useAuthStore } = await import('@/features/identity');
    useUnsavedSolves.setState({
      solves: [{ ...storedSolve('late', 'session-1'), user_id: useAuthStore.getState().user!.id }],
    });

    expect(await screen.findByText('1 solve is not saved yet.')).toBeInTheDocument();
  });

  it('keeps the rest of the page when a part cannot be loaded, and loads it again', async () => {
    const { learning, solving } = stubApis(
      { '/learning/streak': { status: 422 } },
      { completed: ['notation'] },
    );
    solving.solves = solves(42_810);
    solving.failures['GET /statistics/times/AO5/best'] = { status: 404 };
    renderPage();

    expect(
      await screen.findByText('Some of your activity could not be loaded.'),
    ).toBeInTheDocument();
    expect(link('Resume course')).toBeInTheDocument();
    expect(stat('Best single')[0]).toBe('42.81 s');
    expect(stat('Best Ao5')).toEqual(['—', 'Could not be loaded']);
    expect(stat('Learning streak')).toEqual(['—', 'Could not be loaded']);

    learning.answers['/learning/streak'] = {
      status: 200,
      body: { day_count: 1, includes_today: true },
    };
    solving.failures = {};
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(stat('Learning streak')[0]).toBe('1 day'));
    expect(stat('Best Ao5')[1]).toBe('Needs 5 solves in one session');
    expect(
      screen.queryByText('Some of your activity could not be loaded.'),
    ).not.toBeInTheDocument();
  });

  it('keeps the numbers while the lessons load after a retry of the courses', async () => {
    const { learning, solving } = stubApis({ '/courses': { status: 404 } });
    solving.solves = solves(42_810);
    renderPage();
    expect(await screen.findByText('Your courses could not be loaded.')).toBeInTheDocument();

    learning.answers['/courses'] = COURSES;
    learning.answers['/courses/course-1/sections'] = 'pending';
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Loading your courses…')).toBeInTheDocument();
    expect(stat('Best single')[0]).toBe('42.81 s');
  });

  it('still opens the course when its progress cannot be loaded', async () => {
    const { solving } = stubApis({ '/courses/course-1/progress': { status: 404 } });
    solving.solves = solves(42_810);
    renderPage();

    await screen.findByRole('heading', { name: 'Continue learning' });
    expect(learningCard()).toHaveTextContent('Your progress could not be loaded.');
    expect(link('View course')).toHaveAttribute('href', '/courses/course-1');
  });

  it('shows an error when nothing can be loaded, and tries again', async () => {
    const { learning, solving } = stubApis({
      '/courses': 'network-error',
      '/learning/streak': 'network-error',
    });
    solving.failures = {
      'GET /solves': 'network-error',
      'GET /statistics/overview': 'network-error',
      'GET /statistics/times/AO5/best': 'network-error',
    };
    renderPage();
    expect(await screen.findByText('Your activity could not be loaded.')).toBeInTheDocument();

    delete learning.answers['/courses'];
    learning.answers['/learning/streak'] = {
      status: 200,
      body: { day_count: 0, includes_today: false },
    };
    solving.failures = {};
    solving.solves = solves(42_810);
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('table', { name: 'Recent solves' })).toBeInTheDocument();
  });

  describe('for a visitor', () => {
    beforeEach(() => setAuthState('anonymous'));

    it('shows where to begin and asks nothing that needs an account', async () => {
      const { learning, solving } = stubApis();
      renderPage();

      await screen.findByText('3 lessons · from Notation to First-layer corners');
      expect(stat('Learning streak')).toEqual(['—', 'Sign in to track']);
      expect(link('Browse courses')).toHaveAttribute('href', '/courses');
      expect(link('Open timer')).toHaveAttribute('href', '/timer');
      expect(learning.requests).toEqual(['GET /courses', 'GET /courses/course-1/sections']);
      expect(solving.requests).toEqual([]);

      await userEvent.click(link('Sign in to start'));
      expect(
        screen.getByText('Sign in, then /courses/course-1/lessons/notation'),
      ).toBeInTheDocument();
    });

    it('can load the courses again, and still leads on meanwhile', async () => {
      const { learning } = stubApis({ '/courses': { status: 404 } });
      renderPage();

      expect(await screen.findByText('The courses could not be loaded.')).toBeInTheDocument();
      expect(link('Browse courses')).toBeInTheDocument();

      learning.answers['/courses'] = COURSES;
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

      expect(await screen.findByRole('link', { name: 'Sign in to start' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    });

    it('says when the lessons of the course cannot be loaded', async () => {
      stubApis({ '/courses/course-1/sections': { status: 404 } });
      renderPage();

      expect(await screen.findByText('The lessons could not be loaded.')).toBeInTheDocument();
      expect(learningCard()).toHaveTextContent('Beginner 3×3×3');
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });
});
