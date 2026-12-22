import type { LessonSummary } from '../api/types';
import { lessonNumber } from '../lib/course';
import styles from './LessonTrack.module.css';

/** The course's lessons side by side, or as rows where they would not fit. */
export function LessonTrack({ lessons }: { lessons: LessonSummary[] }) {
  return (
    <ol aria-label="Lessons" className={styles.track}>
      {lessons.map((lesson, index) => (
        <li key={lesson.id} className={styles.step}>
          <span aria-hidden="true" className={styles.number}>
            {lessonNumber(index)}
          </span>
          <span>{lesson.title}</span>
        </li>
      ))}
    </ol>
  );
}
