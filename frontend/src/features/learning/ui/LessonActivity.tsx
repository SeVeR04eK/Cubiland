import { Link } from 'react-router';

import { formatRecentDateTime } from '@/shared/lib/formatDate';
import { Button, Spinner, StatusMessage } from '@/shared/ui';

import type { Course, LessonSummary } from '../api/types';
import { lessonNumber, lessonPath } from '../lib/course';
import { type CourseEntry, useCourseList } from '../model/useCourseList';
import styles from './Learning.module.css';
import tableStyles from './LessonActivity.module.css';

/** The lessons the user has started and completed, the latest first. */
export function LessonActivity() {
  const { entries, isPending, hasFailed, isRetrying, retry } = useCourseList();

  if (hasFailed) {
    return (
      <div className={styles.notice}>
        <StatusMessage tone="error">Your lesson history could not be loaded.</StatusMessage>
        <Button kind="secondary" loading={isRetrying} onClick={retry}>
          Retry
        </Button>
      </div>
    );
  }

  if (!entries || isPending) {
    return (
      <p role="status" className={styles.loading}>
        <Spinner />
        Loading your lesson history…
      </p>
    );
  }

  const events = lessonEvents(entries);
  if (events.length === 0) {
    return <p className={styles.secondary}>You have not started a lesson yet.</p>;
  }

  return (
    <table aria-label="Lesson history" className={tableStyles.table}>
      <thead>
        <tr>
          <th scope="col">Lesson</th>
          <th scope="col">Activity</th>
          <th scope="col">Recorded at</th>
        </tr>
      </thead>
      <tbody>
        {events.map(({ course, lesson, number, activity, at }) => (
          <tr key={`${lesson.id} ${activity}`}>
            <th scope="row">
              <span className={styles.number}>{number}</span>
              <Link to={lessonPath(course.id, lesson.id)}>{lesson.title}</Link>
              <small className={tableStyles.course}>{course.title}</small>
            </th>
            <td className={activity === 'Completed' ? styles.done : undefined}>{activity}</td>
            <td>
              <time dateTime={at}>{formatRecentDateTime(at)}</time>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface LessonEvent {
  course: Course;
  lesson: LessonSummary;
  number: string;
  activity: 'Started' | 'Completed';
  at: string;
}

function lessonEvents(entries: CourseEntry[]): LessonEvent[] {
  const events = entries.flatMap(({ course, lessons, progress }) =>
    lessons.flatMap((lesson, index) => {
      const saved = progress?.lessons.find((item) => item.lesson_id === lesson.id);
      const about = { course, lesson, number: lessonNumber(index) };
      const found: LessonEvent[] = [];
      if (saved?.started_at) found.push({ ...about, activity: 'Started', at: saved.started_at });
      if (saved?.completed_at) {
        found.push({ ...about, activity: 'Completed', at: saved.completed_at });
      }
      return found;
    }),
  );
  // Reversed first, so that of two events at the same moment the later step is on top.
  return events.reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
