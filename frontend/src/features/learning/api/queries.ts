import { queryOptions } from '@tanstack/react-query';

import { fetchCourse, fetchCourses, fetchLesson, fetchSections } from './learningApi';

export const coursesQuery = () =>
  queryOptions({ queryKey: ['courses'], queryFn: ({ signal }) => fetchCourses(signal) });

export const courseQuery = (courseId: string) =>
  queryOptions({
    queryKey: ['courses', courseId],
    queryFn: ({ signal }) => fetchCourse(courseId, signal),
  });

export const sectionsQuery = (courseId: string) =>
  queryOptions({
    queryKey: ['courses', courseId, 'sections'],
    queryFn: ({ signal }) => fetchSections(courseId, signal),
  });

export const lessonQuery = (lessonId: string) =>
  queryOptions({
    queryKey: ['lessons', lessonId],
    queryFn: ({ signal }) => fetchLesson(lessonId, signal),
  });
