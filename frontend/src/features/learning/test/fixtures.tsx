import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { Toaster } from '@/shared/ui';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import type {
  Course,
  CourseOutline,
  CourseProgress,
  CourseSection,
  Lesson,
  LessonVideo,
} from '../api/types';
import { lessonsInOrder } from '../lib/course';
import { CourseCatalogPage } from '../ui/CourseCatalogPage';
import { CoursePage } from '../ui/CoursePage';
import { LessonActivity } from '../ui/LessonActivity';
import { LessonCompletionPage } from '../ui/LessonCompletionPage';
import { LessonPage } from '../ui/LessonPage';
import { LessonVideoPage } from '../ui/LessonVideoPage';

export const course: Course = {
  id: 'course-1',
  title: 'Beginner 3×3×3',
  description: 'The layer-by-layer method.',
  puzzle: '3×3×3',
  skill_level: 'BEGINNER',
  position: 1,
  lesson_count: 3,
  published_at: '2026-12-22T00:00:00Z',
  needs_premium: false,
};

// Positions restart in each section and have gaps, as the API allows.
export const sections: CourseSection[] = [
  {
    id: 'section-1',
    course_id: course.id,
    title: 'Before you start',
    description: 'How to hold the cube.',
    position: 1,
    lessons: [
      {
        id: 'notation',
        title: 'Notation',
        position: 1,
        objective: 'Read a sequence of moves.',
      },
    ],
  },
  {
    id: 'section-2',
    course_id: course.id,
    title: 'First layer',
    description: null,
    position: 2,
    lessons: [
      { id: 'cross', title: 'White cross', position: 2, objective: 'Build a white cross.' },
      {
        id: 'corners',
        title: 'First-layer corners',
        position: 5,
        objective: 'Place the four white corners.',
      },
    ],
  },
];

export const outline: CourseOutline = { ...course, sections };

export const lesson: Lesson = {
  id: 'cross',
  course_id: course.id,
  section_id: 'section-2',
  title: 'White cross',
  position: 2,
  published_at: '2026-12-22T00:00:00Z',
  content: {
    version: 1,
    objective: 'Build a white cross.',
    blocks: [
      { type: 'heading', text: 'Make a daisy' },
      { type: 'paragraph', text: 'Use <b>white</b> edges.' },
      { type: 'list', style: 'ordered', items: ['Middle layer', 'Bottom layer'] },
      { type: 'moves', notation: 'F2', description: 'Front face, half turn.' },
      { type: 'image', src: '/lessons/beginner/daisy.svg', alt: 'A daisy', caption: 'The daisy' },
      { type: 'practice', text: 'Three fresh scrambles.', needs_scramble: true },
    ],
  },
};

export const video: LessonVideo = {
  lesson_id: 'cross',
  title: 'White cross',
  parts: [
    { title: 'Start', scenes: [{ type: 'paragraph', text: 'Build a white cross.' }] },
    {
      title: 'Make a daisy',
      scenes: [{ type: 'moves', notation: 'F2', description: 'Front face, half turn.' }],
    },
  ],
};

type Answer = { status: number; body?: unknown } | 'network-error' | 'pending';

const DEFAULT_ANSWERS: Record<string, Answer> = {
  '/features': { status: 200, body: { chat: false, premium: false } },
  '/courses': { status: 200, body: { items: [outline], pagination: { total: 1 } } },
  '/courses/course-1': { status: 200, body: course },
  '/courses/course-1/sections': { status: 200, body: { items: sections } },
  '/learning/streak': { status: 200, body: { day_count: 0, includes_today: false } },
  '/lessons/notation': {
    status: 200,
    body: {
      ...lesson,
      id: 'notation',
      title: 'Notation',
      content: { ...lesson.content, objective: 'Read a sequence of moves.' },
    },
  },
  '/lessons/cross': { status: 200, body: lesson },
  '/lessons/cross/video': { status: 200, body: video },
  '/lessons/corners': {
    status: 200,
    body: {
      ...lesson,
      id: 'corners',
      title: 'First-layer corners',
      content: { ...lesson.content, objective: 'Place the four white corners.' },
    },
  },
};

/** What the user has done in the course; the API derives everything else from it. */
interface SavedProgress {
  completed?: string[];
  opened?: string[];
}

/** The course progress as the API reports it, with the lessons unlocked one by one. */
function courseProgress({ completed, opened }: Required<SavedProgress>): CourseProgress {
  const ids = lessonsInOrder(sections).map((item) => item.id);
  const next = ids.find((id) => !completed.includes(id)) ?? null;
  return {
    course_id: course.id,
    lesson_count: ids.length,
    completed_lesson_count: ids.filter((id) => completed.includes(id)).length,
    next_lesson_id: next,
    lessons: ids.map((id, index) => {
      const done = completed.includes(id);
      return {
        lesson_id: id,
        status: done ? 'COMPLETED' : opened.includes(id) ? 'IN_PROGRESS' : 'NOT_STARTED',
        // Every lesson takes the user a day: started at 10:00, completed at 12:00.
        started_at: done || opened.includes(id) ? `2026-12-${21 + index}T10:00:00` : null,
        completed_at: done ? `2026-12-${21 + index}T12:00:00` : null,
        is_locked: !done && id !== next,
      };
    }),
  };
}

/**
 * Answers the API by path, and keeps the progress in the course as the server
 * would. The returned answers and progress can be changed between calls; an
 * answer for a path, such as a failure, comes before the saved progress.
 */
export function stubApi(overrides: Record<string, Answer> = {}, saved: SavedProgress = {}) {
  useToastStore.setState({ toasts: [] });
  const answers: Record<string, Answer> = { ...DEFAULT_ANSWERS, ...overrides };
  const progress = { completed: saved.completed ?? [], opened: saved.opened ?? [] };
  const requests: string[] = [];

  function answerProgress(path: string): Answer | undefined {
    if (path === '/learning/progress') {
      return { status: 200, body: { items: [courseProgress(progress)] } };
    }
    if (path === '/courses/course-1/progress') {
      return { status: 200, body: courseProgress(progress) };
    }
    const [, id = '', action] = /^\/lessons\/([^/]+)\/(progress|complete)$/.exec(path) ?? [];
    if (!action) return undefined;
    const find = () => courseProgress(progress).lessons.find((item) => item.lesson_id === id);
    if (find()?.is_locked) return { status: 409 };
    if (action === 'complete') progress.completed = [...progress.completed, id];
    else progress.opened = [...progress.opened, id];
    return { status: 200, body: find() };
  }

  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const path = String(input)
      .replace(/^.*\/api\/v1/, '')
      .replace(/\?.*$/, '');
    const request = `${init?.method ?? 'GET'} ${path}`;
    requests.push(request);
    // Some paths answer differently to each method.
    const answer = answers[request] ?? answers[path] ?? answerProgress(path) ?? { status: 404 };
    if (answer === 'pending') return new Promise(() => {});
    if (answer === 'network-error') return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(jsonResponse(answer.status, answer.body));
  });
  vi.stubGlobal('fetch', fetchMock);
  return { answers, progress, requests };
}

/** Leaves the tab and comes back, which loads what is on the page again. */
export function returnToTab(): void {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

export function renderLearning(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/account', element: <LessonActivity /> },
      { path: '/courses', element: <CourseCatalogPage /> },
      { path: '/courses/:courseId', element: <CoursePage /> },
      { path: '/courses/:courseId/lessons/:lessonId', element: <LessonPage /> },
      { path: '/courses/:courseId/lessons/:lessonId/video', element: <LessonVideoPage /> },
      { path: '/courses/:courseId/lessons/:lessonId/complete', element: <LessonCompletionPage /> },
      { path: '/login', element: <p>Sign-in page</p> },
      { path: '/register', element: <p>Registration page</p> },
    ],
    { initialEntries: [path] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return router;
}
