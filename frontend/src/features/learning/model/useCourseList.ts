import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';

import { allCourseProgressQuery, coursesQuery } from '../api/queries';
import type { Course, CourseProgress, LessonSummary } from '../api/types';
import { lessonsInOrder } from '../lib/course';
import { loadFailure } from '@/shared/lib/loadFailure';

export interface CourseEntry {
  course: Course;
  lessons: LessonSummary[];
  /** Missing for a visitor, and when it could not be loaded. */
  progress: CourseProgress | undefined;
}

/** The published courses with their lessons and, when signed in, the user's progress. */
export function useCourseList() {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const courses = useQuery(coursesQuery());
  const progress = useQuery({ ...allCourseProgressQuery(), enabled: signedIn });
  // A query that is not enabled stays pending.
  const queries = signedIn ? [courses, progress] : [courses];

  return {
    entries: courses.data?.map((course): CourseEntry => ({
      course,
      lessons: lessonsInOrder(course.sections),
      progress: progress.data?.find((item) => item.course_id === course.id),
    })),
    isPending: queries.some((query) => query.isPending),
    ...loadFailure(queries),
  };
}
