import { apiRequest } from '@/services/api';

import type { Course, CourseSection, Lesson } from './types';

/** The API's largest page; the catalog shows it whole. */
const CATALOG_LIMIT = 100;

// Published content is public, so these work with and without a session.

export async function fetchCourses(signal?: AbortSignal): Promise<Course[]> {
  const page = await apiRequest<{ items: Course[] }>(`/courses?limit=${CATALOG_LIMIT}`, {
    auth: false,
    signal,
  });
  return page.items;
}

export function fetchCourse(courseId: string, signal?: AbortSignal): Promise<Course> {
  return apiRequest<Course>(`/courses/${encodeURIComponent(courseId)}`, { auth: false, signal });
}

export async function fetchSections(
  courseId: string,
  signal?: AbortSignal,
): Promise<CourseSection[]> {
  const list = await apiRequest<{ items: CourseSection[] }>(
    `/courses/${encodeURIComponent(courseId)}/sections`,
    { auth: false, signal },
  );
  return list.items;
}

export function fetchLesson(lessonId: string, signal?: AbortSignal): Promise<Lesson> {
  return apiRequest<Lesson>(`/lessons/${encodeURIComponent(lessonId)}`, { auth: false, signal });
}
