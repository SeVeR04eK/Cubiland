import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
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
  isBegun,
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
  usePageTitle(course.data?.title ?? t`Course`);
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
        title={t`This course is not here`}
        text={t`It does not exist, or it is not open at the moment.`}
        actions={
          <ButtonLink to="/courses">
            <Trans>Go to Learn</Trans>
          </ButtonLink>
        }
      />
    );
  }

  const failure = loadFailure(queries);
  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The course did not load`}
        text={t`Your finished lessons are not affected. Check your connection, then load it again.`}
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel={t`Loading`} onClick={failure.retry}>
              <Trans>Load it again</Trans>
            </Button>
            <ButtonLink to="/courses" kind="secondary">
              <Trans>Go to Learn</Trans>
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
        text={t`This course has no lessons at the moment.`}
        actions={
          <ButtonLink to="/courses">
            <Trans>Go to Learn</Trans>
          </ButtonLink>
        }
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
          <h1 lang="en" className={styles.title}>
            {course.title}
          </h1>
        </div>
        <p lang="en" className={styles.lead}>
          {course.description}
        </p>
        {isClosed ? (
          <>
            <p className={styles.free}>
              <Trans>This course is part of Premium.</Trans>
            </p>
            <div className={styles.action}>
              <ButtonLink to="/premium">
                <Trans>See Premium</Trans>
              </ButtonLink>
            </div>
            <NextResult lessons={lessons} next={lessons[0]} />
          </>
        ) : progress ? (
          <>
            <p className={styles.summary}>{summary(lessons.length, progress)}</p>
            <div className={styles.action}>
              {next ? (
                <ButtonLink to={lessonPath(course.id, next.id)}>
                  {startLabel(progress, next, lessons.indexOf(next) + 1)}
                </ButtonLink>
              ) : (
                <ButtonLink to="/timer">
                  <Trans>Time a solve</Trans>
                </ButtonLink>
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
              <h2 lang="en" className={styles.heading}>
                {section.title}
              </h2>
              <ol>{section.lessons.map(row)}</ol>
            </section>
          ))
        ) : (
          <section>
            <h2 className={styles.heading}>{lessonsInWords(lessons.length)}</h2>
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

/** "Nine lessons" */
const lessonsInWords = (count: number) =>
  plural(count, {
    one: `${numberWordCapital(count)} lesson`,
    other: `${numberWordCapital(count)} lessons`,
  });

/** Reads the stickers aloud: how many are done, and which one is next. */
function summary(count: number, progress: CourseProgress): string {
  const done = progress.completed_lesson_count;
  if (count === 1) {
    return done ? t`One lesson, one sticker. It is done.` : t`One lesson, one sticker. It is next.`;
  }
  const lessons = lessonsInWords(count);
  const stickers = plural(count, {
    one: `${numberWord(count)} sticker`,
    other: `${numberWord(count)} stickers`,
  });
  let state = t`The white one is next.`;
  if (done >= count) state = t`All of them are done.`;
  else if (done > 0) {
    state = plural(done, {
      one: `${numberWordCapital(done)} is done, and the white one is next.`,
      other: `${numberWordCapital(done)} are done, and the white one is next.`,
    });
  }
  return `${lessons}, ${stickers}. ${state}`;
}

function VisitorActions({ from }: { from: string }) {
  const state: LoginLocationState = { from };
  return (
    <>
      <p className={styles.free}>
        <Trans>
          Lessons are free, but they need an account, so that Cubiland knows which ones you have
          finished.
        </Trans>
      </p>
      <div className={styles.visitorActions}>
        <ButtonLink to="/register" state={state}>
          <Trans>Create free account</Trans>
        </ButtonLink>
        <TextLink to="/login" state={state}>
          <Trans>I already have one</Trans>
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
      <p className={styles.caption}>
        <Trans>After lesson {lessons.indexOf(lesson) + 1}</Trans>
      </p>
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
        <h3 lang="en" className={styles.rowTitle}>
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
        <p lang="en" className={styles.objective}>
          {lesson.objective}
        </p>
        {progress && (
          <p className={cx(styles.phoneState, isDone && styles.done)}>
            {isDone ? t`Done` : isNext ? t`Up next` : t`Locked`}
          </p>
        )}
      </div>
      {isNext && progress ? (
        <ButtonLink to={path} size="small" className={styles.continue}>
          {isBegun(progress, lesson) ? (
            <Trans>
              Continue <span className="visually-hidden">lesson {number}</span>
            </Trans>
          ) : (
            <Trans>
              Start <span className="visually-hidden">lesson {number}</span>
            </Trans>
          )}
        </ButtonLink>
      ) : (
        <span className={cx(styles.state, isDone && styles.done)}>
          {isDone ? <Check aria-hidden="true" /> : <Lock aria-hidden="true" />}
          <span className={progress ? styles.stateLabel : 'visually-hidden'}>
            {isDone ? t`Done` : t`Locked`}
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
        <h1 className="visually-hidden">
          <Trans>Course</Trans>
        </h1>
        <p role="status" className="visually-hidden">
          <Trans>Loading the course</Trans>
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
