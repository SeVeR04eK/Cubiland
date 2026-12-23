import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { ButtonLink, Card, EmptyState, ErrorState, LoadingState, WorkspacePage } from '@/shared/ui';

import { courseProgressQuery, courseQuery, sectionsQuery } from '../api/queries';
import {
  coursePath,
  isUnavailable,
  lessonCount,
  lessonNumber,
  lessonPath,
  lessonsInOrder,
  lessonState,
  nextLesson,
} from '../lib/course';
import styles from './Learning.module.css';
import { StateScreen } from './StateScreen';

/** Confirms a completed lesson and leads on. Opening its address completes nothing. */
export function LessonCompletionPage() {
  const { courseId = '', lessonId = '' } = useParams();
  const course = useQuery(courseQuery(courseId));
  const sections = useQuery(sectionsQuery(courseId));
  const progress = useQuery(courseProgressQuery(courseId));
  const queries = [course, sections, progress];

  const lessons = lessonsInOrder(sections.data ?? []);
  const index = lessons.findIndex((item) => item.id === lessonId);
  const lesson = lessons[index];
  const completed = lessonState(progress.data, lessonId) === 'COMPLETED';

  if (course.data && progress.data && lesson && completed) {
    const next = nextLesson(lessons, progress.data);
    return (
      <WorkspacePage
        title="Lesson complete"
        subtitle={
          progress.data.next_lesson_id
            ? 'Your learning progress has been saved.'
            : 'You have completed every lesson of this course.'
        }
      >
        <Card as="section" title="Progress saved" headingLevel={2} className={styles.saved}>
          <div className={styles.savedLesson}>
            <p>{course.data.title}</p>
            <p>
              Lesson {lessonNumber(index)} · {lesson.title}
            </p>
            <p className={styles.overline}>
              {progress.data.completed_lesson_count} / {lessonCount(progress.data.lesson_count)}
            </p>
            <div aria-hidden="true" className={styles.bar}>
              {progress.data.lessons.map((item) => (
                <span
                  key={item.lesson_id}
                  className={cx(item.status === 'COMPLETED' && styles.barDone)}
                />
              ))}
            </div>
          </div>
          <div className={styles.actions}>
            <ButtonLink to={coursePath(courseId)}>Return to course</ButtonLink>
            {next && (
              <ButtonLink to={lessonPath(courseId, next.id)} kind="secondary">
                Continue learning
              </ButtonLink>
            )}
          </div>
        </Card>
      </WorkspacePage>
    );
  }

  // Without a connection, loading is paused and goes on once there is one.
  const isOffline = queries.some((query) => query.isPaused);

  // Not completed according to old data; wait for what is being loaded.
  if (!isOffline && queries.some((query) => query.isPending || query.isFetching)) {
    return (
      <StateScreen>
        <LoadingState
          headingLevel={1}
          title="Lesson complete"
          description="Loading your progress…"
        />
      </StateScreen>
    );
  }

  if (isOffline || queries.some((query) => query.isError && !isUnavailable(query.error))) {
    return (
      <StateScreen>
        <ErrorState
          headingLevel={1}
          title="Lesson complete"
          message="Your progress could not be loaded."
          onRetry={() => {
            for (const query of queries) {
              if (query.isError || query.isPaused) void query.refetch();
            }
          }}
          action={
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              Return to course
            </ButtonLink>
          }
        />
      </StateScreen>
    );
  }

  return (
    <StateScreen>
      <EmptyState
        headingLevel={1}
        title="Lesson complete"
        description="No lesson completion has been recorded."
        action={<ButtonLink to={coursePath(courseId)}>Return to course</ButtonLink>}
      />
    </StateScreen>
  );
}
