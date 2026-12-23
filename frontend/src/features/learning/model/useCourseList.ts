import { useQueries, useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';

import { courseProgressQuery, coursesQuery, sectionsQuery } from '../api/queries';
import type { Course, CourseProgress, LessonSummary } from '../api/types';
import { lessonsInOrder } from '../lib/course';

export interface CourseEntry {
  course: Course;
  /** Empty when they could not be loaded. */
  lessons: LessonSummary[];
  /** Missing for a visitor, and when it could not be loaded. */
  progress: CourseProgress | undefined;
}

/** The published courses with their lessons and, when signed in, the user's progress. */
export function useCourseList() {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const courses = useQuery(coursesQuery());
  const list = courses.data ?? [];
  const sections = useQueries({ queries: list.map((course) => sectionsQuery(course.id)) });
  const progress = useQueries({
    queries: list.map((course) => ({ ...courseProgressQuery(course.id), enabled: signedIn })),
  });
  // A query that is not enabled stays pending.
  const queries = [courses, ...sections, ...(signedIn ? progress : [])];

  return {
    entries: courses.data?.map((course, index): CourseEntry => ({
      course,
      lessons: lessonsInOrder(sections[index]?.data ?? []),
      progress: progress[index]?.data,
    })),
    isPending: queries.some((query) => query.isPending),
    /** Data that is already here stays when a later refresh fails. */
    isIncomplete: queries.some((query) => query.isError && !query.data),
    /** Loading again what failed before. */
    isRetrying: queries.some((query) => query.isPending && query.isFetched),
    retry: () => {
      for (const query of queries) if (query.isError) void query.refetch();
    },
  };
}
