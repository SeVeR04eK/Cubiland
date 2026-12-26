import { apiRequest } from '@/services/api';

import type {
  Course,
  CourseOutline,
  CourseProgress,
  CourseSection,
  LearningStreak,
  Lesson,
  LessonProgress,
} from './types';

/** The API's largest page. */
const MAX_PAGE = 100;

// Published content is public, so these work with and without a session.

/** Every published course, in the order of the catalog. */
export async function fetchCourses(signal?: AbortSignal): Promise<CourseOutline[]> {
  const courses: CourseOutline[] = [];
  for (;;) {
    const page = await apiRequest<{ items: CourseOutline[]; pagination: { total: number } }>(
      `/courses?limit=${MAX_PAGE}&offset=${courses.length}`,
      { auth: false, signal },
    );
    courses.push(...page.items);
    if (page.items.length === 0 || courses.length >= page.pagination.total) return courses;
  }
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

// Progress belongs to the signed-in user.

export function fetchCourseProgress(
  courseId: string,
  signal?: AbortSignal,
): Promise<CourseProgress> {
  return apiRequest<CourseProgress>(`/courses/${encodeURIComponent(courseId)}/progress`, {
    signal,
  });
}

/** The progress in every course that has lessons. */
export async function fetchAllCourseProgress(signal?: AbortSignal): Promise<CourseProgress[]> {
  const list = await apiRequest<{ items: CourseProgress[] }>('/learning/progress', { signal });
  return list.items;
}

/** The API cannot know when a day begins for the user, so it is told the time zone. */
export function fetchLearningStreak(signal?: AbortSignal): Promise<LearningStreak> {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return apiRequest<LearningStreak>(
    `/learning/streak?${new URLSearchParams({ time_zone: timeZone })}`,
    { signal },
  );
}

export function recordLessonOpened(lessonId: string): Promise<LessonProgress> {
  return apiRequest<LessonProgress>(`/lessons/${encodeURIComponent(lessonId)}/progress`, {
    method: 'PUT',
  });
}

export function completeLesson(lessonId: string): Promise<LessonProgress> {
  return apiRequest<LessonProgress>(`/lessons/${encodeURIComponent(lessonId)}/complete`, {
    method: 'POST',
  });
}
