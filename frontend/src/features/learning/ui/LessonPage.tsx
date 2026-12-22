import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { ButtonLink, Card, EmptyState, ErrorState, LoadingState, WorkspacePage } from '@/shared/ui';

import { courseQuery, lessonQuery, sectionsQuery } from '../api/queries';
import type { LessonSummary } from '../api/types';
import {
  coursePath,
  isUnavailable,
  lessonCount,
  lessonNumber,
  lessonPath,
  lessonsInOrder,
} from '../lib/course';
import styles from './Learning.module.css';
import { LessonBlocks } from './LessonBlocks';
import { StateScreen } from './StateScreen';

/** One lesson to read, beside the list of the course's lessons. */
export function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams();
  const course = useQuery(courseQuery(courseId));
  const sections = useQuery(sectionsQuery(courseId));
  const lesson = useQuery(lessonQuery(lessonId));
  const queries = [course, sections, lesson];

  const lessons = lessonsInOrder(sections.data ?? []);
  const index = lessons.findIndex((item) => item.id === lessonId);
  // A lesson opened under another course's address is not part of this one.
  const misplaced = sections.isSuccess && index === -1;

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

  if (!course.data || !sections.data || !lesson.data) {
    return (
      <StateScreen>
        <LoadingState headingLevel={1} title="Lesson" description="Loading the lesson…" />
      </StateScreen>
    );
  }

  const { content, title } = lesson.data;
  const next = lessons[index + 1];
  const place = `Lesson ${lessonNumber(index)} of ${lessonNumber(lessons.length - 1)}`;

  return (
    <WorkspacePage title={title} subtitle={`${course.data.title} · ${place}`}>
      <div className={styles.columns}>
        <Card as="article" className={styles.reading}>
          <section className={styles.objective}>
            <h2 className={styles.overline}>Objective</h2>
            <p>{content.objective}</p>
          </section>
          <LessonBlocks blocks={content.blocks} />
          <div className={styles.actions}>
            {next && <ButtonLink to={lessonPath(courseId, next.id)}>Next lesson</ButtonLink>}
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              Back to course
            </ButtonLink>
          </div>
        </Card>
        <CourseOutline
          courseId={courseId}
          title={course.data.title}
          lessons={lessons}
          currentId={lessonId}
        />
      </div>
    </WorkspacePage>
  );
}

interface CourseOutlineProps {
  courseId: string;
  title: string;
  lessons: LessonSummary[];
  currentId: string;
}

function CourseOutline({ courseId, title, lessons, currentId }: CourseOutlineProps) {
  return (
    <Card as="section" className={styles.outline}>
      <div className={styles.outlineHeading}>
        <h2>{title}</h2>
        <p className={styles.overline}>{lessonCount(lessons.length)}</p>
      </div>
      <nav aria-label="Course lessons">
        <ol className={styles.outlineList}>
          {lessons.map((lesson, index) => {
            const current = lesson.id === currentId;
            return (
              <li key={lesson.id}>
                <Link
                  to={lessonPath(courseId, lesson.id)}
                  aria-current={current ? 'page' : undefined}
                  className={cx(styles.outlineItem, current && styles.current)}
                >
                  <span aria-hidden="true" className={styles.facelet} />
                  <span className={styles.number}>{lessonNumber(index)}</span>
                  <span className={styles.rowTitle}>{lesson.title}</span>
                  {current && (
                    <span aria-hidden="true" className={styles.overline}>
                      Now
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>
    </Card>
  );
}
