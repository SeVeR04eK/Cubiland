import { Link } from 'react-router';

import { formatClock, formatLongDay, isToday } from '@/shared/lib/formatDate';
import { LinkButton, Skeleton, TextLink } from '@/shared/ui';

import type { Course, LessonSummary } from '../api/types';
import { coursePath, lessonPath } from '../lib/course';
import { type CourseEntry, useCourseList } from '../model/useCourseList';
import styles from './LessonActivity.module.css';
import { LessonCube } from './LessonCube';

/** The lessons the user has started and finished, the latest first. */
export function LessonActivity() {
  const { entries, isPending, hasFailed, isRetrying, retry } = useCourseList();

  if (hasFailed && !isRetrying) {
    return (
      <p role="alert" className={styles.note}>
        Your activity did not load. <LinkButton onClick={retry}>Load it again</LinkButton>
      </p>
    );
  }
  if (!entries || isPending) return <ActivityLoading />;

  const events = lessonEvents(entries);
  if (events.length === 0) {
    const first = entries.find(({ course }) => course.lesson_count > 0)?.course;
    return (
      <p className={styles.note}>
        The lessons you start and finish appear here.{' '}
        <TextLink to={first ? coursePath(first.id) : '/courses'}>Go to the lessons</TextLink>
      </p>
    );
  }

  const hasCourses = new Set(events.map(({ course }) => course.id)).size > 1;
  return (
    <ul className={styles.events}>
      {events.map(({ course, lesson, number, activity, at }) => (
        <li key={`${lesson.id} ${activity}`} className={styles.event}>
          <LessonCube lessonId={lesson.id} ground="sheet" className={styles.cube} />
          <div className={styles.about}>
            <Link to={lessonPath(course.id, lesson.id)} className={styles.title}>
              {lesson.title}
            </Link>
            <p className={styles.quiet}>
              Lesson {number} {hasCourses && `of ${course.title} `}
              {activity}
            </p>
          </div>
          <time dateTime={at} className={styles.quiet}>
            {isToday(at) ? 'Today' : formatLongDay(at)}, {formatClock(at)}
          </time>
        </li>
      ))}
    </ul>
  );
}

function ActivityLoading() {
  return (
    <>
      <p role="status" className="visually-hidden">
        Loading your activity
      </p>
      <div aria-hidden="true" className={styles.events}>
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className={styles.event}>
            <Skeleton className={styles.cubeShape} />
            <Skeleton width={150} height={20} />
          </div>
        ))}
      </div>
    </>
  );
}

interface LessonEvent {
  course: Course;
  lesson: LessonSummary;
  number: number;
  activity: 'started' | 'finished';
  at: string;
}

function lessonEvents(entries: CourseEntry[]): LessonEvent[] {
  const events = entries.flatMap(({ course, lessons, progress }) =>
    lessons.flatMap((lesson, index) => {
      const saved = progress?.lessons.find((item) => item.lesson_id === lesson.id);
      const about = { course, lesson, number: index + 1 };
      const found: LessonEvent[] = [];
      if (saved?.started_at) found.push({ ...about, activity: 'started', at: saved.started_at });
      if (saved?.completed_at) {
        found.push({ ...about, activity: 'finished', at: saved.completed_at });
      }
      return found;
    }),
  );
  // Reversed first, so that of two events at the same moment the later step is on top.
  return events.reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
