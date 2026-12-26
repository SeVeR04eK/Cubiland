import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, Skeleton, TopBarEnd, useFailureMessage } from '@/shared/ui';

import { completeLesson, recordLessonOpened } from '../api/learningApi';
import { courseProgressQuery, courseQuery, lessonQuery, sectionsQuery } from '../api/queries';
import type { Course, CourseProgress, Lesson, LessonSummary } from '../api/types';
import {
  coursePath,
  isUnavailable,
  lessonCompletionPath,
  lessonPath,
  lessonsInOrder,
  lessonState,
  nextLesson,
  whatOpens,
} from '../lib/course';
import { lessonGuide } from '../lib/lessonGuides';
import { areCases, passagesOf } from '../lib/moves';
import { loadFailure } from '@/shared/lib/loadFailure';
import { useSaveProgress } from '../model/useSaveProgress';
import { LessonBlocks } from './LessonBlocks';
import { LessonCase } from './LessonCase';
import { LessonCube } from './LessonCube';
import styles from './LessonPage.module.css';
import { LessonPlayer, LessonPlayerLoading } from './LessonPlayer';
import { LessonStickers } from './LessonStickers';

/** One lesson to read and complete, beside a cube that shows its moves. */
export function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams();
  // Keyed, so that the next lesson does not begin with the state of this one.
  return <LessonLoader key={lessonId} courseId={courseId} lessonId={lessonId} />;
}

function LessonLoader({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const course = useQuery(courseQuery(courseId));
  const sections = useQuery(sectionsQuery(courseId));
  const lesson = useQuery(lessonQuery(lessonId));
  usePageTitle(lesson.data?.title ?? 'Lesson');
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
        title="This lesson is not here"
        text="It does not exist, or it is not open at the moment."
        actions={<ButtonLink to={coursePath(courseId)}>Go to the course</ButtonLink>}
      />
    );
  }

  const failure = loadFailure(queries);
  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The lesson did not load"
        text="Your finished lessons are not affected. Check your connection, then load it again."
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel="Loading" onClick={failure.retry}>
              Load it again
            </Button>
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              Go to the course
            </ButtonLink>
          </>
        }
      />
    );
  }

  if (!course.data || !sections.data || !lesson.data || !progress.data) return <LessonLoading />;

  if (lessonState(progress.data, lessonId) === 'LOCKED') {
    const next = nextLesson(lessons, progress.data);
    return (
      <MatPage
        cube="stuck"
        title={`Lesson ${index + 1} is still locked`}
        text={whatOpens(lessons, index + 1, next)}
        actions={
          <>
            {next && (
              <ButtonLink to={lessonPath(courseId, next.id)}>
                Go to lesson {lessons.indexOf(next) + 1}
              </ButtonLink>
            )}
            <ButtonLink to={coursePath(courseId)} kind="secondary">
              Go to the course
            </ButtonLink>
          </>
        }
      />
    );
  }

  return (
    <LessonView
      course={course.data}
      lessons={lessons}
      index={index}
      lesson={lesson.data}
      progress={progress.data}
    />
  );
}

interface LessonViewProps {
  course: Course;
  lessons: LessonSummary[];
  /** The place of the lesson in the course. */
  index: number;
  lesson: Lesson;
  progress: CourseProgress;
}

function LessonView({ course, lessons, index, lesson, progress }: LessonViewProps) {
  const { content, title } = lesson;
  const guide = lessonGuide(lesson.id);
  const passages = useMemo(() => passagesOf(content.blocks, guide), [content.blocks, guide]);
  const allMoves = useMemo(() => passages.flat(), [passages]);
  const hasCases = areCases(passages);
  /** The case on the cube, and how often the reader has asked for one. */
  const [shown, setShown] = useState({ passage: 0, requests: 0 });
  const stickers = <LessonStickers lessonCount={lessons.length} progress={progress} />;
  const state = lessonState(progress, lesson.id);
  useRecordOpened(lesson.id, state === 'NOT_STARTED');

  return (
    <main className={styles.page}>
      <TopBarEnd>
        <span className={styles.phonePlace}>
          {stickers}
          {index + 1} of {lessons.length}
        </span>
      </TopBarEnd>
      <div data-ground="mat" className={styles.mat}>
        <div className={styles.tools}>
          <p className={styles.place}>
            {stickers}
            <strong>{course.title}</strong>
            <span>
              Lesson {index + 1} of {lessons.length}
            </span>
          </p>
          {allMoves.length > 0 ? (
            <LessonPlayer
              key={shown.requests}
              moves={hasCases ? passages[shown.passage]! : allMoves}
              playsAtOnce={shown.requests > 0}
            />
          ) : (
            <LessonCube lessonId={lesson.id} ground="mat" className={styles.picture} />
          )}
        </div>
      </div>
      <article data-ground="sheet" className={styles.sheet}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{content.objective}</p>
        <LessonBlocks
          blocks={content.blocks}
          renderCase={
            hasCases
              ? (passage, text) => (
                  <LessonCase
                    moves={passages[passage]!}
                    text={text}
                    hasPicture={Boolean(guide.end)}
                    fromAbove={guide.fromAbove}
                    isShown={passage === shown.passage}
                    onShow={() => setShown(({ requests }) => ({ passage, requests: requests + 1 }))}
                  />
                )
              : undefined
          }
        />
        <LessonEnd
          courseId={course.id}
          lessonId={lesson.id}
          isDone={state === 'COMPLETED'}
          number={index + 1}
          following={lessons[index + 1]}
        />
      </article>
    </main>
  );
}

/** Tells the API that the user has started the lesson. */
function useRecordOpened(lessonId: string, isNew: boolean) {
  const { mutate, isError } = useSaveProgress(recordLessonOpened);
  useEffect(() => {
    if (isNew) mutate(lessonId);
  }, [isNew, lessonId, mutate]);
  useFailureMessage({ title: 'Your start was not saved' }, isError && isNew, () =>
    mutate(lessonId),
  );
}

interface LessonEndProps {
  courseId: string;
  lessonId: string;
  isDone: boolean;
  number: number;
  /** The lesson after this one, if there is any. */
  following: LessonSummary | undefined;
}

/** What to do after reading: complete the lesson, or go on if that is done. */
function LessonEnd({ courseId, lessonId, isDone, number, following }: LessonEndProps) {
  const navigate = useNavigate();
  const { mutate, isPending, isSuccess, isError } = useSaveProgress(completeLesson);

  function complete() {
    mutate(lessonId, {
      // Not called when the reader has left the lesson in the meantime.
      onSuccess: () =>
        navigate(lessonCompletionPath(courseId, lessonId), { state: { justDone: true } }),
    });
  }
  // Only the answer may have been lost; then the lesson is done.
  useFailureMessage({ title: 'The lesson could not be saved' }, isError && !isDone, complete);

  if (isDone && !isPending && !isSuccess) {
    return (
      <div className={styles.end}>
        {following ? (
          <ButtonLink to={lessonPath(courseId, following.id)}>Go to lesson {number + 1}</ButtonLink>
        ) : (
          <ButtonLink to={coursePath(courseId)}>Go to the course</ButtonLink>
        )}
        <p>You have finished this lesson.</p>
      </div>
    );
  }

  return (
    <div className={styles.end}>
      <Button loading={isPending || isSuccess} loadingLabel="Saving" onClick={complete}>
        Complete lesson
      </Button>
      <p>
        {following
          ? `Opens lesson ${number + 1}, ${following.title}.`
          : 'This is the last lesson of the course.'}
      </p>
    </div>
  );
}

function LessonLoading() {
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <div className={styles.tools}>
          <div className={styles.place} />
          <LessonPlayerLoading />
        </div>
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        <h1 className="visually-hidden">Lesson</h1>
        <p role="status" className="visually-hidden">
          Loading the lesson
        </p>
        <Skeleton className={styles.titleShape} />
        <Skeleton height={28} className={styles.leadShape} />
        {[220, 132, 132].map((height, index) => (
          <Skeleton key={index} height={height} className={styles.textShape} />
        ))}
      </div>
    </main>
  );
}
