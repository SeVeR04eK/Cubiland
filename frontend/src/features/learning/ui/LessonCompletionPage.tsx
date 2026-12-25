import { useQuery } from '@tanstack/react-query';
import { useLocation, useParams } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { numberWord } from '@/shared/lib/numberWords';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, TextLink } from '@/shared/ui';

import { courseProgressQuery, sectionsQuery } from '../api/queries';
import type { CourseProgress, LessonSummary } from '../api/types';
import {
  coursePath,
  isUnavailable,
  lessonPath,
  lessonsInOrder,
  lessonState,
  nextLesson,
  startLabel,
} from '../lib/course';
import { lessonGuide } from '../lib/lessonGuides';
import { loadFailure } from '@/shared/lib/loadFailure';
import styles from './LessonCompletionPage.module.css';

/** Confirms a completed lesson and leads on. Opening its address completes nothing. */
export function LessonCompletionPage() {
  usePageTitle('Lesson complete');
  const { courseId = '', lessonId = '' } = useParams();
  const sections = useQuery(sectionsQuery(courseId));
  const progress = useQuery(courseProgressQuery(courseId));
  const queries = [sections, progress];

  const lessons = lessonsInOrder(sections.data ?? []);
  const index = lessons.findIndex((item) => item.id === lessonId);
  const toCourse = (kind: 'primary' | 'secondary') => (
    <ButtonLink to={coursePath(courseId)} kind={kind}>
      Go to the course
    </ButtonLink>
  );

  if (progress.data && index >= 0 && lessonState(progress.data, lessonId) === 'COMPLETED') {
    return (
      <CompletedLesson
        courseId={courseId}
        lessons={lessons}
        index={index}
        progress={progress.data}
      />
    );
  }

  // Without a connection, loading is paused and goes on once there is one.
  const isOffline = queries.some((query) => query.isPaused);
  const isMissing = queries.some((query) => isUnavailable(query.error));
  const failure = loadFailure(queries);

  if (isOffline || (failure.hasFailed && !isMissing)) {
    return (
      <MatPage
        cube="stuck"
        title="Your lessons did not load"
        text="Check your connection, then load them again. What you have finished is not affected."
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel="Loading" onClick={failure.retry}>
              Load them again
            </Button>
            {toCourse('secondary')}
          </>
        }
      />
    );
  }

  // Not completed according to old data; wait for what is being loaded.
  if (queries.some((query) => query.isPending || query.isFetching)) {
    return (
      <main data-ground="mat" className={styles.page}>
        <h1 className="visually-hidden">Lesson complete</h1>
        <p role="status" className="visually-hidden">
          Loading your lessons
        </p>
      </main>
    );
  }

  return (
    <MatPage
      cube="lostCorner"
      title="This lesson is not finished"
      text="Complete it at the end of its text. The next one opens then."
      actions={toCourse('primary')}
    />
  );
}

interface CompletedLessonProps {
  courseId: string;
  lessons: LessonSummary[];
  /** The place of the finished lesson in the course. */
  index: number;
  progress: CourseProgress;
}

function CompletedLesson({ courseId, lessons, index, progress }: CompletedLessonProps) {
  const location = useLocation();
  // Only right after the lesson, and not when the page is opened again.
  const justDone = Boolean((location.state as { justDone?: boolean } | null)?.justDone);
  const next = nextLesson(lessons, progress);

  return (
    <main data-ground="mat" className={styles.page}>
      <ol
        aria-label="Lessons of the course"
        className={cx(styles.map, lessons.length > 9 && styles.large, justDone && styles.justDone)}
      >
        {lessons.map((lesson, place) => {
          const isDone = lessonState(progress, lesson.id) === 'COMPLETED';
          const isNext = lesson.id === next?.id;
          return (
            <li
              key={lesson.id}
              className={cx(
                styles.sticker,
                isDone && styles.done,
                isNext && styles.next,
                place === index && styles.current,
              )}
            >
              <span className={styles.number}>{place + 1}</span>
              <span title={lesson.title} className={styles.name}>
                {lesson.title}
                <span className="visually-hidden">
                  {isDone ? ', done' : isNext ? ', next' : ', locked'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className={styles.text}>
        <h1 className={styles.title}>Lesson {index + 1} is done</h1>
        <p className={styles.lead}>{whatNow(lessons, index, next)}</p>
        <div className={styles.actions}>
          {next && (
            <ButtonLink to={lessonPath(courseId, next.id)}>
              {startLabel(progress, next)} lesson {lessons.indexOf(next) + 1}
            </ButtonLink>
          )}
          <ButtonLink to="/timer" kind={next ? 'secondary' : 'primary'}>
            Time a solve
          </ButtonLink>
        </div>
        <p className={styles.back}>
          <TextLink to={coursePath(courseId)}>Back to the course</TextLink>
        </p>
      </div>
    </main>
  );
}

/** What the reader can do now, and what comes next. */
function whatNow(lessons: LessonSummary[], index: number, next: LessonSummary | undefined): string {
  const outcome = lessonGuide(lessons[index]!.id).outcome;
  let following: string;
  if (next) {
    const { purpose } = lessonGuide(next.id);
    following = `Lesson ${lessons.indexOf(next) + 1} is open now: ${purpose ? `it ${purpose}` : next.title}.`;
  } else {
    following =
      lessons.length === 1
        ? 'That was the whole course.'
        : `You have finished all ${numberWord(lessons.length)} lessons of the course.`;
  }
  return outcome ? `${outcome} ${following}` : following;
}
