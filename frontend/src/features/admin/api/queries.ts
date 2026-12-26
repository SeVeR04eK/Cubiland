import { queryOptions } from '@tanstack/react-query';

import { fetchCourse, fetchCourses, fetchLesson, fetchVisits } from './adminApi';

/** The start of the keys below, so that all of it can be loaded again at once. */
export const ADMIN_CONTENT = ['admin', 'content'];

export const adminCoursesQuery = () =>
  queryOptions({
    queryKey: [...ADMIN_CONTENT, 'courses'],
    queryFn: ({ signal }) => fetchCourses(signal),
  });

export const adminCourseQuery = (courseId: string) =>
  queryOptions({
    queryKey: [...ADMIN_CONTENT, 'course', courseId],
    queryFn: ({ signal }) => fetchCourse(courseId, signal),
  });

export const adminLessonQuery = (lessonId: string) =>
  queryOptions({
    queryKey: [...ADMIN_CONTENT, 'lesson', lessonId],
    queryFn: ({ signal }) => fetchLesson(lessonId, signal),
  });

export const visitsQuery = (days: number) =>
  queryOptions({
    queryKey: ['admin', 'visits', days],
    queryFn: ({ signal }) => fetchVisits(days, signal),
  });
