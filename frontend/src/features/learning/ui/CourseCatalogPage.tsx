import { useQueries, useQuery } from '@tanstack/react-query';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { ButtonLink, Card, EmptyState, ErrorState, LoadingState, WorkspacePage } from '@/shared/ui';

import { coursesQuery, sectionsQuery } from '../api/queries';
import type { Course, CourseSection } from '../api/types';
import { coursePath, lessonCount, lessonPath, lessonsInOrder, SKILL_LEVELS } from '../lib/course';
import styles from './Learning.module.css';
import { LessonTrack } from './LessonTrack';
import { StateScreen } from './StateScreen';

/** The published courses. Open to everyone; starting one needs an account. */
export function CourseCatalogPage() {
  const courses = useQuery(coursesQuery());
  const sections = useQueries({
    queries: (courses.data ?? []).map((course) => sectionsQuery(course.id)),
  });

  // Data that is already here stays on screen when a later refresh fails.
  if (courses.isError && !courses.data) {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Courses"
          message="Courses could not be loaded."
          onRetry={() => void courses.refetch()}
        />
      </StateScreen>
    );
  }

  if (courses.isPending || sections.some((query) => query.isPending)) {
    return (
      <StateScreen>
        <LoadingState headingLevel={1} title="Courses" description="Loading courses…" />
      </StateScreen>
    );
  }

  if (courses.data.length === 0) {
    return (
      <StateScreen>
        <EmptyState
          headingLevel={1}
          title="Courses"
          description="No courses are available right now."
        />
      </StateScreen>
    );
  }

  return (
    <WorkspacePage title="Courses" subtitle="Learn to solve the 3×3×3 cube, step by step.">
      {courses.data.map((course, index) => (
        <CourseCard key={course.id} course={course} sections={sections[index]?.data} />
      ))}
    </WorkspacePage>
  );
}

interface CourseCardProps {
  course: Course;
  /** Missing when they could not be loaded; the course page can still be opened. */
  sections: CourseSection[] | undefined;
}

function CourseCard({ course, sections }: CourseCardProps) {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const lessons = lessonsInOrder(sections ?? []);
  const start = lessons[0] && lessonPath(course.id, lessons[0].id);
  const loginState: LoginLocationState = { from: start };

  return (
    <Card as="article">
      <div className={styles.summary}>
        <p className={styles.overline}>
          {[course.puzzle, SKILL_LEVELS[course.skill_level], lessonCount(course.lesson_count)].join(
            ' · ',
          )}
        </p>
        <h2>{course.title}</h2>
        <p>{course.description}</p>
      </div>
      <div className={styles.actions}>
        {start &&
          (signedIn ? (
            <ButtonLink to={start}>Start course</ButtonLink>
          ) : (
            <ButtonLink to="/login" state={loginState}>
              Sign in to start
            </ButtonLink>
          ))}
        <ButtonLink to={coursePath(course.id)} kind="secondary">
          View course
        </ButtonLink>
      </div>
      {lessons.length > 0 && <LessonTrack lessons={lessons} />}
    </Card>
  );
}
