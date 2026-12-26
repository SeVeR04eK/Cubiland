import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { Toaster } from '@/shared/ui';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import type {
  AdminCourseOutline,
  AdminLesson,
  AdminLessonSummary,
  AdminSection,
} from '../api/types';
import { AdminLayout } from '../ui/AdminLayout';
import { CourseEditorPage } from '../ui/CourseEditorPage';
import { CoursesPage } from '../ui/CoursesPage';
import { LessonEditorPage, NewLessonPage } from '../ui/LessonEditorPage';
import { ReportsPage } from '../ui/ReportsPage';
import { VisitsPage } from '../ui/VisitsPage';

const CHANGED_AT = '2026-12-20T10:00:00Z';

export const lessonOf = (
  id: string,
  changes: Partial<AdminLessonSummary> = {},
): AdminLessonSummary => ({
  id,
  title: `Lesson ${id}`,
  status: 'PUBLISHED',
  is_deletable: false,
  updated_at: CHANGED_AT,
  ...changes,
});

export const sectionOf = (id: string, lessons: AdminLessonSummary[]): AdminSection => ({
  id,
  title: `Section ${id}`,
  description: null,
  lessons,
});

export function courseOf(changes: Partial<AdminCourseOutline> = {}): AdminCourseOutline {
  const sections = changes.sections ?? [
    sectionOf('first', [lessonOf('a'), lessonOf('b')]),
    sectionOf('second', [lessonOf('c')]),
  ];
  const lessons = sections.flatMap((section) => section.lessons);
  return {
    id: 'course-1',
    title: 'Roux',
    description: 'Blocks first, then the last layer.',
    puzzle: '3×3×3',
    skill_level: 'INTERMEDIATE',
    status: 'PUBLISHED',
    source: 'PANEL',
    lesson_count: lessons.filter(({ status }) => status !== 'ARCHIVED').length,
    published_lesson_count: lessons.filter(({ status }) => status === 'PUBLISHED').length,
    is_deletable: false,
    updated_at: CHANGED_AT,
    ...changes,
    sections,
  };
}

export const fullLesson = (changes: Partial<AdminLesson> = {}): AdminLesson => ({
  ...lessonOf('a', { title: 'The first block' }),
  course_id: 'course-1',
  section_id: 'first',
  content: {
    version: 1,
    objective: 'Build a block.',
    blocks: [
      { type: 'paragraph', text: 'Begin with an edge.' },
      { type: 'moves', notation: "R U R'", description: 'Brings the pair home.' },
    ],
  },
  ...changes,
});

interface AdminAnswer {
  status: number;
  body?: unknown;
}

const isContent = (body: unknown): body is AdminCourseOutline | AdminLesson =>
  typeof body === 'object' && body !== null && 'id' in body;

/**
 * Answers by method and path, and keeps what was sent. A course or lesson that answers a
 * change is what the API has from then on. The answers can be changed later.
 */
export function stubAdminApi(answers: Record<string, AdminAnswer>) {
  useToastStore.setState({ toasts: [] });
  const sent: { request: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init) => {
      const path = String(input).replace(/^.*\/api\/v1/, '');
      const request = `${init?.method ?? 'GET'} ${path}`;
      if (request.startsWith('GET')) {
        const { status, body } = answers[path] ?? answers[request] ?? { status: 404 };
        return Promise.resolve(jsonResponse(status, body));
      }
      const { body: data } = init ?? {};
      sent.push({
        request,
        ...(data ? { body: data instanceof Blob ? data : JSON.parse(String(data)) } : {}),
      });
      const { status, body } = answers[request] ?? { status: 500 };
      if (isContent(body)) {
        const kind = 'sections' in body ? 'courses' : 'lessons';
        answers[`/admin/${kind}/${body.id}`] = { status: 200, body };
      }
      return Promise.resolve(jsonResponse(status, body));
    }),
  );
  return { answers, sent };
}

export function renderAdmin(path: string) {
  const router = createMemoryRouter(
    [
      {
        element: <AdminLayout />,
        children: [
          { path: '/admin', element: <CoursesPage /> },
          { path: '/admin/visits', element: <VisitsPage /> },
          { path: '/admin/reports', element: <ReportsPage /> },
        ],
      },
      { path: '/admin/courses/:courseId', element: <CourseEditorPage /> },
      { path: '/admin/courses/:courseId/sections/:sectionId/new', element: <NewLessonPage /> },
      { path: '/admin/courses/:courseId/lessons/:lessonId', element: <LessonEditorPage /> },
      { path: '/learn', element: <p>Learn page</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={createTestClient()}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return router;
}
