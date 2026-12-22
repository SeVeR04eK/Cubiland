import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';

import type { Course, CourseSection, Lesson } from '../api/types';
import { CourseCatalogPage } from '../ui/CourseCatalogPage';
import { CoursePage } from '../ui/CoursePage';
import { LessonPage } from '../ui/LessonPage';

export const course: Course = {
  id: 'course-1',
  title: 'Beginner 3×3×3',
  description: 'The layer-by-layer method.',
  puzzle: '3×3×3',
  skill_level: 'BEGINNER',
  position: 1,
  lesson_count: 3,
  published_at: '2026-12-22T00:00:00Z',
};

// Positions restart in each section and have gaps, as the API allows.
export const sections: CourseSection[] = [
  {
    id: 'section-1',
    course_id: course.id,
    title: 'Before you start',
    description: 'How to hold the cube.',
    position: 1,
    lessons: [{ id: 'notation', title: 'Notation', position: 1 }],
  },
  {
    id: 'section-2',
    course_id: course.id,
    title: 'First layer',
    description: null,
    position: 2,
    lessons: [
      { id: 'cross', title: 'White cross', position: 2 },
      { id: 'corners', title: 'First-layer corners', position: 5 },
    ],
  },
];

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
      { type: 'practice', text: 'Three fresh scrambles.' },
    ],
  },
};

type Answer = { status: number; body?: unknown } | 'network-error' | 'pending';

const DEFAULT_ANSWERS: Record<string, Answer> = {
  '/courses': { status: 200, body: { items: [course] } },
  '/courses/course-1': { status: 200, body: course },
  '/courses/course-1/sections': { status: 200, body: { items: sections } },
  '/lessons/cross': { status: 200, body: lesson },
};

/** Answers the API by path; the returned object can be changed between calls. */
export function stubApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = { ...DEFAULT_ANSWERS, ...overrides };
  const fetchMock = vi.fn<typeof fetch>((input) => {
    const path = String(input)
      .replace(/^.*\/api\/v1/, '')
      .replace(/\?.*$/, '');
    const answer = answers[path] ?? { status: 404 };
    if (answer === 'pending') return new Promise(() => {});
    if (answer === 'network-error') return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(jsonResponse(answer.status, answer.body));
  });
  vi.stubGlobal('fetch', fetchMock);
  return { answers, fetchMock };
}

export function renderLearning(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/courses', element: <CourseCatalogPage /> },
      { path: '/courses/:courseId', element: <CoursePage /> },
      { path: '/courses/:courseId/lessons/:lessonId', element: <LessonPage /> },
      { path: '/login', element: <p>Sign-in page</p> },
    ],
    { initialEntries: [path] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
