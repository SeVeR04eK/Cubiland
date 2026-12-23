import { Link } from 'react-router';

import { ButtonLink, Card, EmptyState, ErrorState, LoadingState, WorkspacePage } from '@/shared/ui';

import type { CourseProgress } from '../api/types';
import {
  coursePath,
  hasStarted,
  LESSON_STATES,
  lessonNumber,
  lessonPath,
  type LessonState,
  lessonState,
  nextLesson,
  resumeLabel,
} from '../lib/course';
import { type CourseEntry, useCourseList } from '../model/useCourseList';
import styles from './Learning.module.css';
import tableStyles from './LearningProgressPage.module.css';
import { StateScreen } from './StateScreen';

/** The user's progress, lesson by lesson, in every course they have started. */
export function LearningProgressPage() {
  const { entries, isPending, isIncomplete, retry } = useCourseList();

  if (isIncomplete) {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Learning progress"
          message="Your progress could not be loaded."
          onRetry={retry}
        />
      </StateScreen>
    );
  }

  if (!entries || isPending) {
    return (
      <StateScreen>
        <LoadingState
          headingLevel={1}
          title="Learning progress"
          description="Loading your progress…"
        />
      </StateScreen>
    );
  }

  const started = entries.flatMap(({ course, lessons, progress }) =>
    progress && hasStarted(progress) ? [{ course, lessons, progress }] : [],
  );
  if (started.length === 0) {
    return (
      <StateScreen>
        <EmptyState
          headingLevel={1}
          title="Learning progress"
          description="No learning progress yet. Explore the beginner course."
          action={<ButtonLink to="/courses">Browse courses</ButtonLink>}
        />
      </StateScreen>
    );
  }

  return (
    <WorkspacePage
      title="Learning progress"
      subtitle="Your saved progress in the courses you have started."
    >
      {started.map((entry) => (
        <CourseProgressCard key={entry.course.id} {...entry} />
      ))}
    </WorkspacePage>
  );
}

const NEXT_STEPS: Record<LessonState, string> = {
  COMPLETED: 'View course',
  IN_PROGRESS: 'Resume',
  NOT_STARTED: 'Start',
  // The page of a locked lesson says which one to complete first.
  LOCKED: 'View availability',
};

type CourseProgressCardProps = CourseEntry & { progress: CourseProgress };

function CourseProgressCard({ course, lessons, progress }: CourseProgressCardProps) {
  const next = nextLesson(lessons, progress);

  return (
    <Card as="section" title={course.title} headingLevel={2}>
      <table className={tableStyles.table}>
        <thead>
          <tr>
            <th scope="col">Lesson</th>
            <th scope="col">Progress</th>
            <th scope="col">Next step</th>
          </tr>
        </thead>
        <tbody>
          {lessons.map((lesson, index) => {
            const state = lessonState(progress, lesson.id);
            const opened = state === 'COMPLETED' || state === 'IN_PROGRESS';
            return (
              <tr key={lesson.id}>
                <th scope="row">
                  <span className={styles.number}>{lessonNumber(index)}</span>
                  {lesson.title}
                </th>
                <td className={opened ? undefined : tableStyles.notStarted}>
                  {LESSON_STATES[state === 'LOCKED' ? 'NOT_STARTED' : state]}
                </td>
                <td>
                  <Link
                    to={
                      state === 'COMPLETED'
                        ? coursePath(course.id)
                        : lessonPath(course.id, lesson.id)
                    }
                    aria-label={`${NEXT_STEPS[state]}: ${lesson.title}`}
                  >
                    {NEXT_STEPS[state]}
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={styles.actions}>
        {next && (
          <ButtonLink to={lessonPath(course.id, next.id)}>{resumeLabel(progress)}</ButtonLink>
        )}
        <ButtonLink to={coursePath(course.id)} kind="secondary">
          Course overview
        </ButtonLink>
      </div>
    </Card>
  );
}
