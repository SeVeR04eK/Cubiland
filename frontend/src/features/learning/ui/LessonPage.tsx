import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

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

import { completeLesson, recordLessonOpened } from '../api/learningApi';
import { courseProgressQuery, courseQuery, lessonQuery, sectionsQuery } from '../api/queries';
import type { CourseProgress, LessonSummary } from '../api/types';
import {
  coursePath,
  isUnavailable,
  lessonCompletionPath,
  lessonNumber,
  lessonPath,
  lessonsInOrder,
  lessonState,
  nextLesson,
} from '../lib/course';
import { useSaveProgress } from '../model/useSaveProgress';
import styles from './Learning.module.css';
import { LessonBlocks } from './LessonBlocks';
import { StateScreen } from './StateScreen';

/** One lesson to read and complete, beside the list of the course's lessons. */
export function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams();
  // Keyed, so that a failed save is not shown on the next lesson.
  return <LessonView key={lessonId} courseId={courseId} lessonId={lessonId} />;
}

function LessonView({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const navigate = useNavigate();
  const course = useQuery(courseQuery(courseId));
  const sections = useQuery(sectionsQuery(courseId));
  const lesson = useQuery(lessonQuery(lessonId));
  const progress = useQuery(courseProgressQuery(courseId));
  const queries = [course, sections, lesson, progress];
  const { mutate: recordOpened, isError: openingFailed } = useSaveProgress(
    courseId,
    recordLessonOpened,
  );
  const completion = useSaveProgress(courseId, completeLesson);

  const lessons = lessonsInOrder(sections.data ?? []);
  const index = lessons.findIndex((item) => item.id === lessonId);
  // A lesson opened under another course's address is not part of this one.
  const misplaced = sections.isSuccess && index === -1;
  const state = lessonState(progress.data, lessonId);

  const firstOpening = lesson.isSuccess && !misplaced && state === 'NOT_STARTED';
  useEffect(() => {
    if (firstOpening) recordOpened(lessonId);
  }, [firstOpening, lessonId, recordOpened]);

  function complete() {
    completion.mutate(lessonId, {
      // Not called when the reader has left the lesson in the meantime.
      onSuccess: () => navigate(lessonCompletionPath(courseId, lessonId)),
    });
  }

  if (misplaced || queries.some((query) => isUnavailable(query.error))) {
    return (
      <StateScreen>
        <EmptyState
          headingLevel={1}
          title="Lesson"
          description="Lesson content is not available right now."
          action={<ButtonLink to={coursePath(courseId)}>Back to course</ButtonLink>}
        />
      </StateScreen>
    );
  }

  if (queries.some((query) => query.isError && !query.data)) {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Lesson"
          message="The lesson could not be loaded."
          onRetry={() => {
            for (const query of queries) if (query.isError) void query.refetch();
          }}
          action={
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              Back to course
            </ButtonLink>
          }
        />
      </StateScreen>
    );
  }

  if (!course.data || !sections.data || !lesson.data || !progress.data) {
    return (
      <StateScreen>
        <LoadingState headingLevel={1} title="Lesson" description="Loading the lesson…" />
      </StateScreen>
    );
  }

  const { content, title } = lesson.data;

  if (state === 'LOCKED') {
    return (
      <LockedLesson courseId={courseId} title={title} next={nextLesson(lessons, progress.data)} />
    );
  }

  if (completion.isPending || completion.isSuccess) {
    return (
      <StateScreen>
        <LoadingState
          headingLevel={1}
          title="Lesson complete"
          description="Saving your progress…"
        />
      </StateScreen>
    );
  }

  // The answer to a saved completion can get lost; the reloaded progress knows better.
  if (completion.isError && state !== 'COMPLETED') {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Lesson complete"
          message="Your progress was not saved."
          onRetry={complete}
          action={
            <Button kind="secondary" onClick={completion.reset}>
              Back to lesson
            </Button>
          }
        />
      </StateScreen>
    );
  }

  const following = lessons[index + 1];
  const place = `Lesson ${lessonNumber(index)} of ${lessonNumber(lessons.length - 1)}`;

  return (
    <WorkspacePage title={title} subtitle={`${course.data.title} · ${place}`}>
      {openingFailed && state === 'NOT_STARTED' && (
        <div className={styles.notice}>
          <StatusMessage tone="error">Your lesson progress could not be saved.</StatusMessage>
          <Button kind="secondary" onClick={() => recordOpened(lessonId)}>
            Retry
          </Button>
        </div>
      )}
      <div className={styles.columns}>
        <Card as="article" className={styles.reading}>
          <section className={styles.objective}>
            <h2 className={styles.overline}>Objective</h2>
            <p>{content.objective}</p>
          </section>
          <LessonBlocks blocks={content.blocks} />
          <div className={styles.actions}>
            {state !== 'COMPLETED' && <Button onClick={complete}>Complete lesson</Button>}
            {state === 'COMPLETED' &&
              following &&
              lessonState(progress.data, following.id) !== 'LOCKED' && (
                <ButtonLink to={lessonPath(courseId, following.id)}>Next lesson</ButtonLink>
              )}
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              Back to course
            </ButtonLink>
          </div>
        </Card>
        <CourseOutline
          courseId={courseId}
          title={course.data.title}
          lessons={lessons}
          progress={progress.data}
          currentId={lessonId}
        />
      </div>
    </WorkspacePage>
  );
}

interface LockedLessonProps {
  courseId: string;
  title: string;
  next: LessonSummary | undefined;
}

/** Stands in for a lesson whose turn has not come yet. */
function LockedLesson({ courseId, title, next }: LockedLessonProps) {
  return (
    <StateScreen>
      <EmptyState
        headingLevel={1}
        title={title}
        description={
          next
            ? `This lesson is locked. Lessons are completed one by one, so complete “${next.title}” first.`
            : 'This lesson is locked. Lessons are completed one by one, in the order of the course.'
        }
        action={
          <>
            {next && <ButtonLink to={lessonPath(courseId, next.id)}>Go to {next.title}</ButtonLink>}
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              Back to course
            </ButtonLink>
          </>
        }
      />
    </StateScreen>
  );
}

interface CourseOutlineProps {
  courseId: string;
  title: string;
  lessons: LessonSummary[];
  progress: CourseProgress;
  currentId: string;
}

function CourseOutline({ courseId, title, lessons, progress, currentId }: CourseOutlineProps) {
  return (
    <Card as="section" className={styles.outline}>
      <div className={styles.outlineHeading}>
        <h2>{title}</h2>
        <p className={styles.overline}>
          {progress.completed_lesson_count} of {progress.lesson_count} complete
        </p>
      </div>
      <nav aria-label="Course lessons">
        <ol className={styles.outlineList}>
          {lessons.map((lesson, index) => (
            <li key={lesson.id}>
              <OutlineItem
                courseId={courseId}
                lesson={lesson}
                number={lessonNumber(index)}
                current={lesson.id === currentId}
                progress={progress}
              />
            </li>
          ))}
        </ol>
      </nav>
    </Card>
  );
}

interface OutlineItemProps {
  courseId: string;
  lesson: LessonSummary;
  number: string;
  current: boolean;
  progress: CourseProgress;
}

function OutlineItem({ courseId, lesson, number, current, progress }: OutlineItemProps) {
  const state = lessonState(progress, lesson.id);
  const done = state === 'COMPLETED';
  const className = cx(styles.outlineItem, done && styles.completed, current && styles.current);
  const content = (
    <>
      <span aria-hidden="true" className={styles.facelet} />
      <span className={styles.number}>{number}</span>
      <span className={styles.rowTitle}>{lesson.title}</span>
    </>
  );

  if (state === 'LOCKED') {
    return (
      <div className={className}>
        {content}
        <Lock role="img" aria-label="Locked" size={14} />
      </div>
    );
  }
  return (
    <Link
      to={lessonPath(courseId, lesson.id)}
      aria-current={current ? 'page' : undefined}
      className={className}
    >
      {content}
      {done && <span className={cx(styles.overline, styles.done)}>Done</span>}
      {current && !done && (
        <span aria-hidden="true" className={styles.overline}>
          Now
        </span>
      )}
    </Link>
  );
}
