import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { cx } from '@/shared/lib/cx';
import {
  Button,
  ButtonLink,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusMessage,
  WorkspacePage,
} from '@/shared/ui';

import {
  coursePath,
  hasStarted,
  lessonCount,
  lessonPath,
  nextLesson,
  SKILL_LEVELS,
} from '../lib/course';
import { type CourseEntry, useCourseList } from '../model/useCourseList';
import styles from './Learning.module.css';
import { LessonTrack } from './LessonTrack';
import { StateScreen } from './StateScreen';

/** The published courses. Open to everyone; starting one needs an account. */
export function CourseCatalogPage() {
  const { entries, isPending, isIncomplete, isRetrying, retry } = useCourseList();

  // A course whose lessons or progress are missing can still be opened.
  if (!entries && isIncomplete) {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Courses"
          message="Courses could not be loaded."
          onRetry={retry}
        />
      </StateScreen>
    );
  }

  if (!entries || (isPending && !isRetrying)) {
    return (
      <StateScreen>
        <LoadingState headingLevel={1} title="Courses" description="Loading courses…" />
      </StateScreen>
    );
  }

  if (entries.length === 0) {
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
      {(isIncomplete || isRetrying) && (
        <div className={styles.notice}>
          <StatusMessage tone="error">Some course details could not be loaded.</StatusMessage>
          <Button kind="secondary" loading={isRetrying} onClick={retry}>
            Retry
          </Button>
        </div>
      )}
      {entries.map((entry) => (
        <CourseCard key={entry.course.id} {...entry} />
      ))}
    </WorkspacePage>
  );
}

function CourseCard({ course, lessons, progress }: CourseEntry) {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const next = nextLesson(lessons, progress);
  const started = progress !== undefined && hasStarted(progress);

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
        {started && (
          <p className={cx(styles.overline, styles.done)}>
            {progress.completed_lesson_count} of {lessonCount(progress.lesson_count)} done
            {next && ` · Next: ${next.title}`}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        {signedIn
          ? next && (
              <ButtonLink to={lessonPath(course.id, next.id)}>
                {started ? 'Resume course' : 'Start course'}
              </ButtonLink>
            )
          : lessons[0] && (
              <ButtonLink
                to="/login"
                state={{ from: lessonPath(course.id, lessons[0].id) } satisfies LoginLocationState}
              >
                Sign in to start
              </ButtonLink>
            )}
        <ButtonLink to={coursePath(course.id)} kind="secondary">
          View course
        </ButtonLink>
      </div>
      {lessons.length > 0 && <LessonTrack lessons={lessons} progress={progress} />}
    </Card>
  );
}
