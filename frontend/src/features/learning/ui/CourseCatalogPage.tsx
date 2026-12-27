import { countOf } from '@/shared/lib/countOf';
import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Check, Lock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { useFeature } from '@/services/features';
import { cx } from '@/shared/lib/cx';
import { numberWord } from '@/shared/lib/numberWords';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, Skeleton, TextLink } from '@/shared/ui';

import type { LessonSummary } from '../api/types';
import {
  coursePath,
  courseToContinue,
  lessonPath,
  lessonState,
  nextLesson,
  startLabel,
} from '../lib/course';
import { type CourseEntry, useCourseList } from '../model/useCourseList';
import styles from './CourseCatalogPage.module.css';
import { LessonCube } from './LessonCube';
import { LessonDialog } from './LessonDialog';

/** The course the user is in, and what else there is. Open to everyone. */
export function CourseCatalogPage() {
  usePageTitle(t`Learn`);
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { entries, isPending, hasFailed, isRetrying, retry } = useCourseList();
  const shown = entries && (courseToContinue(entries) ?? entries[0]);
  const isMissing = !shown || shown.lessons.length === 0 || (signedIn && !shown.progress);

  if (hasFailed && isMissing) {
    return (
      <MatPage
        cube="stuck"
        title={t`The courses did not load`}
        text={t`Your finished lessons are not affected. Check your connection, then load them again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load them again</Trans>
          </Button>
        }
      />
    );
  }

  if (!entries || (isPending && isMissing)) return <CoursesLoading />;

  if (!shown) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`There is no course yet`}
        text={t`The first lessons are being written. Until then, you can time your solves.`}
        actions={
          <ButtonLink to="/timer">
            <Trans>Open the timer</Trans>
          </ButtonLink>
        }
      />
    );
  }

  const others = entries.filter((entry) => entry !== shown);
  // Another course starts over, without a dialog about a lesson of this one.
  return <Courses key={shown.course.id} shown={shown} others={others} />;
}

function Courses({ shown, others }: { shown: CourseEntry; others: CourseEntry[] }) {
  const { course, lessons, progress, isClosed } = shown;
  const next = nextLesson(lessons, progress);
  const hasPremium = useFeature('premium');
  const [chosen, setChosen] = useState<LessonSummary | null>(null);

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <div className={styles.head}>
          <div className={styles.about}>
            <h1 lang="en" className={styles.title}>
              {course.title}
            </h1>
            <p lang="en" className={styles.lead}>
              {course.description}
            </p>
          </div>
          <CourseAction entry={shown} />
        </div>
        <ol className={styles.lessons}>
          {lessons.map((lesson) => {
            const state = lessonState(progress, lesson.id);
            const isLocked = state === 'LOCKED' || isClosed;
            const content = (
              <>
                <LessonCube lessonId={lesson.id} ground="mat" className={styles.cube} />
                <span className={cx(styles.state, state === 'COMPLETED' && styles.done)}>
                  {state === 'COMPLETED' && <Check aria-hidden="true" className={styles.icon} />}
                  {state === 'COMPLETED' && t`Done`}
                  {isLocked && state !== 'COMPLETED' && (
                    <Lock aria-label={t`Locked`} className={styles.icon} />
                  )}
                  {lesson.id === next?.id && !isClosed && t`Up next`}
                </span>
                {/* The space keeps the two words apart when they are read aloud. */}{' '}
                <span lang="en" className={styles.name}>
                  {lesson.title}
                </span>
              </>
            );
            return (
              <li key={lesson.id}>
                {isLocked ? (
                  <button
                    type="button"
                    className={cx(styles.lesson, styles.locked)}
                    onClick={() => setChosen(lesson)}
                  >
                    {content}
                  </button>
                ) : (
                  <Link to={lessonPath(course.id, lesson.id)} className={styles.lesson}>
                    {content}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div data-ground="sheet" className={styles.sheet}>
        <section className={styles.how}>
          <h2 className={styles.heading}>
            <Trans>How the course works</Trans>
          </h2>
          <p>
            <Trans>
              Lessons open one after another. Finish one and the next is unlocked; finished lessons
              stay open, so you can go back to a step at any time.
            </Trans>
          </p>
          <p>
            <Trans>You need any {course.puzzle} cube.</Trans>{' '}
            {hasPremium && course.needs_premium
              ? t`The course is part of Premium.`
              : t`The course is free.`}
          </p>
          <TextLink to={coursePath(course.id)} className={styles.all}>
            {plural(lessons.length, {
              one: 'See the lesson',
              other: `See all ${numberWord(lessons.length)} lessons`,
            })}
          </TextLink>
        </section>
        {others.length > 0 && (
          <section className={styles.others}>
            <h2 className={styles.heading}>
              <Trans>More courses</Trans>
            </h2>
            <ul>
              {others.map(({ course: other }) => (
                <li key={other.id} className={styles.row}>
                  <h3 className={styles.rowTitle}>
                    <Link to={coursePath(other.id)} className={styles.rowLink}>
                      {other.title}
                    </Link>
                  </h3>
                  <p className={styles.rowText}>{other.description}</p>
                  <span className={styles.rowState}>
                    {hasPremium && other.needs_premium && 'Premium, '}
                    {countOf(other.lesson_count, 'lesson')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <LessonDialog
        courseId={course.id}
        lessons={lessons}
        next={next}
        lesson={chosen}
        isClosed={isClosed}
        onClose={() => setChosen(null)}
      />
    </main>
  );
}

/** The one main action: it goes on with the course, or it makes that possible. */
function CourseAction({ entry }: { entry: CourseEntry }) {
  const { course, lessons, progress, isClosed } = entry;
  const first = lessons[0];
  if (!first) return null;
  if (isClosed) {
    return (
      <ButtonLink to="/premium" className={styles.action}>
        <Trans>See Premium</Trans>
      </ButtonLink>
    );
  }
  if (!progress) {
    const state: LoginLocationState = { from: lessonPath(course.id, first.id) };
    return (
      <ButtonLink to="/register" state={state} className={styles.action}>
        <Trans>Create free account</Trans>
      </ButtonLink>
    );
  }
  const next = nextLesson(lessons, progress);
  if (!next) {
    return (
      <ButtonLink to="/timer" className={styles.action}>
        <Trans>Time a solve</Trans>
      </ButtonLink>
    );
  }
  return (
    <ButtonLink to={lessonPath(course.id, next.id)} className={styles.action}>
      {startLabel(progress, next, lessons.indexOf(next) + 1)}
    </ButtonLink>
  );
}

/** Shapes where the course will stand. What is the same for every course is there already. */
function CoursesLoading() {
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <h1 className="visually-hidden">
          <Trans>Learn</Trans>
        </h1>
        <p role="status" className="visually-hidden">
          <Trans>Loading the courses</Trans>
        </p>
        <div className={styles.head}>
          <div className={styles.about}>
            <Skeleton className={styles.titleShape} />
            <Skeleton className={styles.leadShape} />
          </div>
          <Skeleton className={cx(styles.action, styles.actionShape)} />
        </div>
        <div className={styles.lessons}>
          {[1, 2, 3].map((lesson) => (
            <Skeleton key={lesson} className={styles.lessonShape} />
          ))}
        </div>
      </div>
      <div data-ground="sheet" className={styles.sheet} />
    </main>
  );
}
