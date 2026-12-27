import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import type { ComponentType, ReactNode } from 'react';

import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage } from '@/shared/ui';

import { courseProgressQuery, courseQuery, lessonQuery, sectionsQuery } from '../api/queries';
import type { Course, CourseProgress, Lesson, LessonSummary } from '../api/types';
import {
  coursePath,
  isUnavailable,
  lessonPath,
  lessonsInOrder,
  lessonState,
  needsPremium,
  nextLesson,
  whatOpens,
} from '../lib/course';

export interface LessonViewProps {
  course: Course;
  lessons: LessonSummary[];
  /** The place of the lesson in the course. */
  index: number;
  lesson: Lesson;
  progress: CourseProgress;
}

interface LessonLoaderProps {
  courseId: string;
  lessonId: string;
  /** What the title of the page says about the lesson. */
  pageTitle?: (lesson: string) => string;
  loading: ReactNode;
  View: ComponentType<LessonViewProps>;
}

/** Loads a lesson that is open to the reader, or says why it cannot be shown. */
export function LessonLoader({
  courseId,
  lessonId,
  pageTitle = (lesson) => lesson,
  loading,
  View,
}: LessonLoaderProps) {
  const course = useQuery(courseQuery(courseId));
  const sections = useQuery(sectionsQuery(courseId));
  const lesson = useQuery(lessonQuery(lessonId));
  usePageTitle(lesson.data ? pageTitle(lesson.data.title) : t`Lesson`);
  const progress = useQuery(courseProgressQuery(courseId));
  const queries = [course, sections, lesson, progress];

  const lessons = lessonsInOrder(sections.data ?? []);
  const index = lessons.findIndex((item) => item.id === lessonId);
  // A lesson opened under another course's address is not part of this one.
  const misplaced = sections.isSuccess && index === -1;

  if (misplaced || queries.some((query) => isUnavailable(query.error))) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`This lesson is not here`}
        text={t`It does not exist, or it is not open at the moment.`}
        actions={
          <ButtonLink to={coursePath(courseId)}>
            <Trans>Go to the course</Trans>
          </ButtonLink>
        }
      />
    );
  }

  if (needsPremium(lesson.error)) {
    return (
      <MatPage
        cube="stuck"
        title={t`This lesson is in Premium`}
        text={t`The beginner course stays free. Premium adds more courses after it.`}
        actions={
          <>
            <ButtonLink to="/premium">
              <Trans>See Premium</Trans>
            </ButtonLink>
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              <Trans>Go to the course</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }

  const failure = loadFailure(queries);
  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The lesson did not load`}
        text={t`Your finished lessons are not affected. Check your connection, then load it again.`}
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel={t`Loading`} onClick={failure.retry}>
              <Trans>Load it again</Trans>
            </Button>
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              <Trans>Go to the course</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }

  if (!course.data || !sections.data || !lesson.data || !progress.data) return loading;

  if (lessonState(progress.data, lessonId) === 'LOCKED') {
    const next = nextLesson(lessons, progress.data);
    return (
      <MatPage
        cube="stuck"
        title={t`Lesson ${index + 1} is still locked`}
        text={whatOpens(lessons, index + 1, next)}
        actions={
          <>
            {next && (
              <ButtonLink to={lessonPath(courseId, next.id)}>
                <Trans>Go to lesson {lessons.indexOf(next) + 1}</Trans>
              </ButtonLink>
            )}
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              <Trans>Go to the course</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }

  return (
    <View
      course={course.data}
      lessons={lessons}
      index={index}
      lesson={lesson.data}
      progress={progress.data}
    />
  );
}
