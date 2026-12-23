import { cx } from '@/shared/lib/cx';

import type { CourseProgress, LessonSummary } from '../api/types';
import { lessonNumber, lessonState } from '../lib/course';
import styles from './LessonTrack.module.css';

interface LessonTrackProps {
  lessons: LessonSummary[];
  progress: CourseProgress | undefined;
}

/** The course's lessons side by side, or as rows where they would not fit. */
export function LessonTrack({ lessons, progress }: LessonTrackProps) {
  return (
    <ol aria-label="Lessons" className={styles.track}>
      {lessons.map((lesson, index) => {
        const done = lessonState(progress, lesson.id) === 'COMPLETED';
        const next = lesson.id === progress?.next_lesson_id;
        return (
          <li key={lesson.id} className={cx(styles.step, done && styles.done, next && styles.next)}>
            <span aria-hidden="true" className={styles.number}>
              {lessonNumber(index)}
            </span>
            <span>{lesson.title}</span>
            {(done || next) && (
              <span className="visually-hidden">{done ? ', done' : ', next lesson'}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
