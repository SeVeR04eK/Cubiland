import { useQuery } from '@tanstack/react-query';
import { Check, Lock } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { useIsLocked } from '@/features/premium';
import { cx } from '@/shared/lib/cx';
import { numberWord, numberWordCapital } from '@/shared/lib/numberWords';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, Skeleton, TextLink } from '@/shared/ui';

import { courseProgressQuery, courseQuery, sectionsQuery } from '../api/queries';
import type { Course, CourseProgress, CourseSection, LessonSummary } from '../api/types';
import {
  isUnavailable,
  lessonPath,
  lessonsInOrder,
  lessonState,
  nextLesson,
  startLabel,
} from '../lib/course';
import { lessonGuide } from '../lib/lessonGuides';
import { loadFailure } from '@/shared/lib/loadFailure';
import styles from './CoursePage.module.css';
import { LessonCube } from './LessonCube';
import { LessonDialog } from './LessonDialog';
import { LessonStickers } from './LessonStickers';

/** A course and its lessons. Visitors see the list; the lessons need an account. */
export function CoursePage() {
  const { courseId = '' } = useParams();
  const course = useQuery(courseQuery(courseId));
  usePageTitle(course.data?.title ?? 'Course');
  const sections = useQuery(sectionsQuery(courseId));
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const progress = useQuery({ ...courseProgressQuery(courseId), enabled: signedIn });
  const isLocked = useIsLocked();
  // A query that is not enabled stays pending.
  const queries = signedIn ? [course, sections, progress] : [course, sections];

  if (queries.some((query) => isUnavailable(query.error))) {
    return (
      <MatPage
        cube="lostCorner"
        title="This course is not here"
        text="It does not exist, or it is not open at the moment."
        actions={<ButtonLink to="/courses">Go to Learn</ButtonLink>}
      />
    );
  }

  const failure = loadFailure(queries);
  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The course did not load"
        text="Your finished lessons are not affected. Check your connection, then load it again."
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel="Loading" onClick={failure.retry}>
              Load it again
            </Button>
            <ButtonLink to="/courses" kind="secondary">
              Go to Learn
            </ButtonLink>
          </>
        }
      />
    );
  }

  if (
    !course.data ||
    !sections.data ||
    (signedIn && !progress.data) ||
    (course.data.needs_premium && isLocked === undefined)
  ) {
    return <CourseLoading />;
  }

  if (lessonsInOrder(sections.data).length === 0) {
    return (
      <MatPage
        cube="lostCorner"
        title={course.data.title}
        text="This course has no lessons at the moment."
        actions={<ButtonLink to="/courses">Go to Learn</ButtonLink>}
      />
    );
  }

  return (
    <CourseView
      course={course.data}
      sections={sections.data}
      progress={signedIn ? progress.data : undefined}
      isClosed={course.data.needs_premium && isLocked === true}
    />
  );
}

interface CourseViewProps {
  course: Course;
  sections: CourseSection[];
  /** Missing for a visitor. */
  progress: CourseProgress | undefined;
  /** Whether the user would need Premium for the lessons. */
  isClosed: boolean;
}

function CourseView({ course, sections, progress, isClosed }: CourseViewProps) {
  const [chosen, setChosen] = useState<LessonSummary | null>(null);
  const lessons = lessonsInOrder(sections);
  const next = nextLesson(lessons, progress);
  const row = (lesson: LessonSummary) => (
    <LessonRow
      key={lesson.id}
      courseId={course.id}
      lesson={lesson}
      number={lessons.indexOf(lesson) + 1}
      progress={progress}
      isClosed={isClosed}
      onLocked={() => setChosen(lesson)}
    />
  );

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <div className={styles.head}>
          <LessonStickers
            lessonCount={lessons.length}
            // None is next while the course is closed.
            progress={isClosed && progress ? { ...progress, next_lesson_id: null } : progress}
            className={styles.stickers}
          />
          <h1 className={styles.title}>{course.title}</h1>
        </div>
        <p className={styles.lead}>{course.description}</p>
        {isClosed ? (
          <>
            <p className={styles.free}>This course is part of Premium.</p>
            <div className={styles.action}>
              <ButtonLink to="/premium">See Premium</ButtonLink>
            </div>
            <NextResult lessons={lessons} next={lessons[0]} />
          </>
        ) : progress ? (
          <>
            <p className={styles.summary}>{summary(lessons.length, progress)}</p>
            <div className={styles.action}>
              {next ? (
                <ButtonLink to={lessonPath(course.id, next.id)}>
                  {startLabel(progress, next)} lesson {lessons.indexOf(next) + 1}
                </ButtonLink>
              ) : (
                <ButtonLink to="/timer">Time a solve</ButtonLink>
              )}
            </div>
            <NextResult lessons={lessons} next={next} />
          </>
        ) : (
          <VisitorActions from={lessonPath(course.id, lessons[0]!.id)} />
        )}
      </div>

      <div
        data-ground="sheet"
        className={cx(styles.sheet, progress ? styles.bySection : styles.forVisitor)}
      >
        {progress ? (
          sections.map((section) => (
            <section key={section.id}>
              <h2 className={styles.heading}>{section.title}</h2>
              <ol>{section.lessons.map(row)}</ol>
            </section>
          ))
        ) : (
          <section>
            <h2 className={styles.heading}>
              {numberWordCapital(lessons.length)} {lessons.length === 1 ? 'lesson' : 'lessons'}
            </h2>
            <ol>{lessons.map(row)}</ol>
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

/** Reads the stickers aloud: how many are done, and which one is next. */
function summary(count: number, progress: CourseProgress): string {
  const done = progress.completed_lesson_count;
  if (count === 1) return `One lesson, one sticker. ${done ? 'It is done.' : 'It is next.'}`;
  const stickers = `${numberWordCapital(count)} lessons, ${numberWord(count)} stickers.`;
  if (done >= count) return `${stickers} All of them are done.`;
  if (done === 0) return `${stickers} The white one is next.`;
  return `${stickers} ${numberWordCapital(done)} ${done === 1 ? 'is' : 'are'} done, and the white one is next.`;
}

function VisitorActions({ from }: { from: string }) {
  const state: LoginLocationState = { from };
  return (
    <>
      <p className={styles.free}>
        Lessons are free, but they need an account, so that Cubiland knows which ones you have
        finished.
      </p>
      <div className={styles.visitorActions}>
        <ButtonLink to="/register" state={state}>
          Create free account
        </ButtonLink>
        <TextLink to="/login" state={state}>
          I already have one
        </TextLink>
      </div>
    </>
  );
}

/** The cube that the user will hold after the next lesson that ends with one. */
function NextResult({ lessons, next }: { lessons: LessonSummary[]; next?: LessonSummary }) {
  const isResult = (lesson: LessonSummary) => lessonGuide(lesson.id).isResult;
  const lesson = next
    ? lessons.slice(lessons.indexOf(next)).find(isResult)
    : lessons.findLast(isResult);
  if (!lesson) return null;
  return (
    <>
      <p className={styles.caption}>After lesson {lessons.indexOf(lesson) + 1}</p>
      <div className={styles.result}>
        <LessonCube lessonId={lesson.id} ground="mat" className={styles.resultCube} />
      </div>
    </>
  );
}

interface LessonRowProps {
  courseId: string;
  lesson: LessonSummary;
  number: number;
  progress: CourseProgress | undefined;
  /** Whether the user would need Premium for it. */
  isClosed: boolean;
  /** Called when the user chooses a lesson that is not open. */
  onLocked: () => void;
}

function LessonRow({ courseId, lesson, number, progress, isClosed, onLocked }: LessonRowProps) {
  const state = lessonState(progress, lesson.id);
  const isDone = state === 'COMPLETED';
  const isLocked = state === 'LOCKED' || isClosed;
  const isNext = !isDone && !isLocked;
  const path = lessonPath(courseId, lesson.id);
  const title = `${number}. ${lesson.title}`;

  return (
    <li className={cx(styles.row, isLocked && !isDone && styles.locked)}>
      <LessonCube lessonId={lesson.id} ground="sheet" className={styles.cube} />
      <div className={styles.text}>
        <h3 className={styles.rowTitle}>
          {isNext && title}
          {isDone && !isLocked && (
            <Link to={path} className={styles.open}>
              {title}
            </Link>
          )}
          {isLocked && (
            <button type="button" className={styles.open} onClick={onLocked}>
              {title}
            </button>
          )}
        </h3>
        <p className={styles.objective}>{lesson.objective}</p>
        {progress && (
          <p className={cx(styles.phoneState, isDone && styles.done)}>
            {isDone ? 'Done' : isNext ? 'Up next' : 'Locked'}
          </p>
        )}
      </div>
      {isNext && progress ? (
        <ButtonLink to={path} size="small" className={styles.continue}>
          {startLabel(progress, lesson)} <span className="visually-hidden">lesson {number}</span>
        </ButtonLink>
      ) : (
        <span className={cx(styles.state, isDone && styles.done)}>
          {isDone ? <Check aria-hidden="true" /> : <Lock aria-hidden="true" />}
          <span className={progress ? styles.stateLabel : 'visually-hidden'}>
            {isDone ? 'Done' : 'Locked'}
          </span>
        </span>
      )}
    </li>
  );
}

function CourseLoading() {
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <h1 className="visually-hidden">Course</h1>
        <p role="status" className="visually-hidden">
          Loading the course
        </p>
        <Skeleton className={styles.headShape} />
        <Skeleton className={styles.leadShape} />
        <Skeleton className={styles.actionShape} />
      </div>
      <div data-ground="sheet" className={cx(styles.sheet, styles.bySection)}>
        <section>
          <Skeleton width={220} height={34} className={styles.heading} />
          {[1, 2, 3].map((lesson) => (
            <div key={lesson} className={styles.row}>
              <Skeleton className={styles.cubeShape} />
              <Skeleton width="60%" height={28} />
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
