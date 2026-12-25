import { Check, Lock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { cx } from '@/shared/lib/cx';
import { numberWord } from '@/shared/lib/numberWords';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, Skeleton, TextLink } from '@/shared/ui';

import type { LessonSummary } from '../api/types';
import {
  coursePath,
  courseToContinue,
  lessonCount,
  lessonPath,
  lessonState,
  nextLesson,
  startLabel,
} from '../lib/course';
import { type CourseEntry, useCourseList } from '../model/useCourseList';
import styles from './CourseCatalogPage.module.css';
import { LessonCube } from './LessonCube';
import { LessonDialog } from './LessonDialog';

/** Courses that are being written, with the part of the text that a phone has no room for. */
const LATER = [
  {
    title: 'CFOP',
    text: 'The method most fast solvers use',
    more: ': cross, first two layers, last layer',
  },
  { title: 'Full CFOP', text: 'All 57 OLL and 21 PLL cases', more: ', learned in groups' },
];

/** The course the user is in, and what else there is. Open to everyone. */
export function CourseCatalogPage() {
  usePageTitle('Learn');
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { entries, isPending, hasFailed, isRetrying, retry } = useCourseList();
  const shown = entries && (courseToContinue(entries) ?? entries[0]);
  const isMissing = !shown || shown.lessons.length === 0 || (signedIn && !shown.progress);

  if (hasFailed && isMissing) {
    return (
      <MatPage
        cube="stuck"
        title="The courses did not load"
        text="Your finished lessons are not affected. Check your connection, then load them again."
        actions={
          <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
            Load them again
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
        title="There is no course yet"
        text="The first lessons are being written. Until then, you can time your solves."
        actions={<ButtonLink to="/timer">Open the timer</ButtonLink>}
      />
    );
  }

  const others = entries.filter((entry) => entry !== shown);
  // Another course starts over, without a dialog about a lesson of this one.
  return <Courses key={shown.course.id} shown={shown} others={others} />;
}

function Courses({ shown, others }: { shown: CourseEntry; others: CourseEntry[] }) {
  const { course, lessons, progress } = shown;
  const next = nextLesson(lessons, progress);
  const [chosen, setChosen] = useState<LessonSummary | null>(null);
  const titles = [shown, ...others].map((entry) => entry.course.title);
  const later = LATER.filter(({ title }) => !titles.includes(title));

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <div className={styles.head}>
          <div className={styles.about}>
            <h1 className={styles.title}>{course.title}</h1>
            <p className={styles.lead}>{course.description}</p>
          </div>
          <CourseAction entry={shown} />
        </div>
        <ol className={styles.lessons}>
          {lessons.map((lesson) => {
            const state = lessonState(progress, lesson.id);
            const content = (
              <>
                <LessonCube lessonId={lesson.id} ground="mat" className={styles.cube} />
                <span className={cx(styles.state, state === 'COMPLETED' && styles.done)}>
                  {state === 'COMPLETED' && <Check aria-hidden="true" className={styles.icon} />}
                  {state === 'COMPLETED' && 'Done'}
                  {state === 'LOCKED' && <Lock aria-label="Locked" className={styles.icon} />}
                  {lesson.id === next?.id && 'Up next'}
                </span>
                {/* The space keeps the two words apart when they are read aloud. */}{' '}
                <span className={styles.name}>{lesson.title}</span>
              </>
            );
            return (
              <li key={lesson.id}>
                {state === 'LOCKED' ? (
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
          <h2 className={styles.heading}>How the course works</h2>
          <p>
            Lessons open one after another. Finish one and the next is unlocked; finished lessons
            stay open, so you can go back to a step at any time.
          </p>
          <p>You need any {course.puzzle} cube. The course is free.</p>
          <TextLink to={coursePath(course.id)} className={styles.all}>
            {lessons.length === 1
              ? 'See the lesson'
              : `See all ${numberWord(lessons.length)} lessons`}
          </TextLink>
        </section>
        <div className={styles.lists}>
          {others.length > 0 && (
            <section>
              <h2 className={styles.heading}>More courses</h2>
              <ul>
                {others.map(({ course: other }) => (
                  <li key={other.id} className={styles.row}>
                    <h3 className={styles.rowTitle}>
                      <Link to={coursePath(other.id)} className={styles.rowLink}>
                        {other.title}
                      </Link>
                    </h3>
                    <p className={styles.rowText}>{other.description}</p>
                    <span className={styles.rowState}>{lessonCount(other.lesson_count)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {later.length > 0 && (
            <section>
              <h2 className={styles.heading}>Later</h2>
              <ul>
                {later.map(({ title, text, more }) => (
                  <li key={title} className={styles.row}>
                    <h3 className={styles.rowTitle}>{title}</h3>
                    <p className={styles.rowText}>
                      {text}
                      <span className={styles.largeOnly}>{more}</span>.
                    </p>
                    <span className={styles.rowState}>In preparation</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <LessonDialog
        courseId={course.id}
        lessons={lessons}
        next={next}
        lesson={chosen}
        onClose={() => setChosen(null)}
      />
    </main>
  );
}

/** The one main action: it goes on with the course, or it makes that possible. */
function CourseAction({ entry: { course, lessons, progress } }: { entry: CourseEntry }) {
  const first = lessons[0];
  if (!first) return null;
  if (!progress) {
    const state: LoginLocationState = { from: lessonPath(course.id, first.id) };
    return (
      <ButtonLink to="/register" state={state} className={styles.action}>
        Create free account
      </ButtonLink>
    );
  }
  const next = nextLesson(lessons, progress);
  if (!next) {
    return (
      <ButtonLink to="/timer" className={styles.action}>
        Time a solve
      </ButtonLink>
    );
  }
  return (
    <ButtonLink to={lessonPath(course.id, next.id)} className={styles.action}>
      {startLabel(progress, next)} lesson {lessons.indexOf(next) + 1}
    </ButtonLink>
  );
}

/** Shapes where the course will stand. What is the same for every course is there already. */
function CoursesLoading() {
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <h1 className="visually-hidden">Learn</h1>
        <p role="status" className="visually-hidden">
          Loading the courses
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
