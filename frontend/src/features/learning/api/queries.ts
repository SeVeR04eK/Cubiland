import { queryOptions } from '@tanstack/react-query';

import {
  fetchAllCourseProgress,
  fetchCourse,
  fetchCourseProgress,
  fetchCourses,
  fetchLearningStreak,
  fetchLesson,
  fetchLessonVideo,
  fetchSections,
} from './learningApi';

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

export const lessonVideoQuery = (lessonId: string) =>
  queryOptions({
    queryKey: ['lessons', lessonId, 'video'],
    queryFn: ({ signal }) => fetchLessonVideo(lessonId, signal),
  });

/** The signed-in user's progress. Signing out empties the cache, so the key needs no user. */
export const courseProgressQuery = (courseId: string) =>
  queryOptions({
    queryKey: ['course-progress', courseId],
    queryFn: ({ signal }) => fetchCourseProgress(courseId, signal),
  });

/** The key is the start of the one above, so that both can be loaded again at once. */
export const allCourseProgressQuery = () =>
  queryOptions({
    queryKey: ['course-progress'],
    queryFn: ({ signal }) => fetchAllCourseProgress(signal),
  });

export const learningStreakQuery = () =>
  queryOptions({
    queryKey: ['learning-streak'],
    queryFn: ({ signal }) => fetchLearningStreak(signal),
  });
