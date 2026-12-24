import type { ReactNode } from 'react';

import {
  type CourseEntry,
  coursePath,
  hasStarted,
  LESSON_STATES,
  lessonCount,
  lessonPath,
} from '@/features/learning';
import { cx } from '@/shared/lib/cx';
import { ButtonLink } from '@/shared/ui';

import { courseContents, nextLessonOf } from '../lib/learning';
import styles from './Overview.module.css';

interface LearningCardProps {
  /** The course to continue; undefined when there is none. */
  entry: CourseEntry | undefined;
  /** Whether the courses are loaded for the first time. */
  loading: boolean;
  /** Whether the courses could not be loaded. */
  failed: boolean;
}

/** The user's course with the way to their next lesson. */
export function LearningCard({ entry, loading, failed }: LearningCardProps) {
  if (loading) {
    return (
      <LearningCardFrame title="Learning">
        <p role="status">Loading your courses…</p>
      </LearningCardFrame>
    );
  }
  if (!entry) {
    return (
      <LearningCardFrame title="Learning">
        <p>
          {failed ? 'Your courses could not be loaded.' : 'No courses are available right now.'}
        </p>
      </LearningCardFrame>
    );
  }

  const { course, progress } = entry;
  const viewCourse = (
    <ButtonLink to={coursePath(course.id)} kind="secondary">
      View course
    </ButtonLink>
  );
  // The course can still be opened without its progress.
  if (!progress) {
    return (
      <LearningCardFrame title="Continue learning" actions={viewCourse}>
        <p>{course.title}</p>
        <p>Your progress could not be loaded.</p>
      </LearningCardFrame>
    );
  }

  const next = nextLessonOf(progress);
  if (!next) {
    return (
      <LearningCardFrame title="Course completed" entry={entry} actions={viewCourse}>
        <p>{course.title}</p>
        <p>You have completed every lesson.</p>
      </LearningCardFrame>
    );
  }

  const started = hasStarted(progress);
  return (
    <LearningCardFrame
      title={started ? 'Continue learning' : 'Start learning'}
      entry={started ? entry : undefined}
      actions={
        <>
          <ButtonLink to={lessonPath(course.id, next.id)}>
            {started ? 'Resume course' : 'Start course'}
          </ButtonLink>
          {started ? (
            viewCourse
          ) : (
            <ButtonLink to="/courses" kind="secondary">
              Browse courses
            </ButtonLink>
          )}
        </>
      }
    >
      <p>{course.title}</p>
      <p>
        {started ? `Lesson ${next.number} · ${LESSON_STATES[next.status]}` : courseContents(entry)}
      </p>
    </LearningCardFrame>
  );
}

interface LearningCardFrameProps {
  title: string;
  /** Shows how far the user is in this course. */
  entry?: CourseEntry;
  actions?: ReactNode;
  children: ReactNode;
}

export function LearningCardFrame({ title, entry, actions, children }: LearningCardFrameProps) {
  return (
    <section aria-labelledby="learning" className={styles.card}>
      <div className={styles.course}>
        <h2 id="learning">{title}</h2>
        {children}
      </div>
      {entry?.progress && (
        <div className={styles.progress}>
          <p>
            {entry.progress.completed_lesson_count} / {lessonCount(entry.progress.lesson_count)}
          </p>
          <div aria-hidden="true" className={styles.bar}>
            {entry.progress.lessons.map(({ lesson_id, status }) => (
              <span
                key={lesson_id}
                className={cx(
                  status === 'COMPLETED' && styles.done,
                  lesson_id === entry.progress?.next_lesson_id && styles.next,
                )}
              />
            ))}
          </div>
        </div>
      )}
      {actions && <div className={styles.actions}>{actions}</div>}
    </section>
  );
}
