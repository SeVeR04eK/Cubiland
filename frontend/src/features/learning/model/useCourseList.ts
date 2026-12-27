import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { useIsLocked } from '@/features/premium';

import { allCourseProgressQuery, coursesQuery } from '../api/queries';
import type { Course, CourseProgress, LessonSummary } from '../api/types';
import { lessonsInOrder } from '../lib/course';
import { loadFailure } from '@/shared/lib/loadFailure';

export interface CourseEntry {
  course: Course;
  lessons: LessonSummary[];
  /** Missing for a visitor, and when it could not be loaded. */
  progress: CourseProgress | undefined;
  /** Whether the user would need Premium for its lessons. */
  isClosed: boolean;
}

/** The published courses with their lessons and, when signed in, the user's progress. */
export function useCourseList() {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const courses = useQuery(coursesQuery());
  const progress = useQuery({ ...allCourseProgressQuery(), enabled: signedIn });
  const isLocked = useIsLocked();
  // A query that is not enabled stays pending.
  const queries = signedIn ? [courses, progress] : [courses];

  return {
    entries: courses.data?.map((course): CourseEntry => ({
      course,
      lessons: lessonsInOrder(course.sections),
      progress: progress.data?.find((item) => item.course_id === course.id),
      isClosed: course.needs_premium && isLocked === true,
    })),
    isPending:
      queries.some((query) => query.isPending) ||
      (isLocked === undefined && courses.data?.some((course) => course.needs_premium)),
    ...loadFailure(queries),
  };
}
