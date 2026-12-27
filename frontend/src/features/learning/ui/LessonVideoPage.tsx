import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useParams } from 'react-router';

import { prefersReducedMotion } from '@/shared/lib/prefersReducedMotion';
import { Button, ButtonLink, MatPage, Skeleton, TextLink, TopBarEnd } from '@/shared/ui';

import { lessonVideoQuery } from '../api/queries';
import { isUnavailable, lessonPath, lessonState, needsPremium } from '../lib/course';
import { lessonGuide } from '../lib/lessonGuides';
import { videoFrom } from '../lib/video';
import { useRecordOpened } from '../model/useRecordOpened';
import { LessonEnd } from './LessonEnd';
import { LessonLoader, type LessonViewProps } from './LessonLoader';
import lessonStyles from './LessonPage.module.css';
import { LessonStickers } from './LessonStickers';
import styles from './LessonVideoPage.module.css';
import { VideoPlayer } from './VideoPlayer';

/** A lesson to watch: the cube does its moves, with the text as captions. */
export function LessonVideoPage() {
  const { courseId = '', lessonId = '' } = useParams();
  return (
    <LessonLoader
      // The next lesson does not begin with the state of this one.
      key={lessonId}
      courseId={courseId}
      lessonId={lessonId}
      pageTitle={(lesson) => `${lesson}, video`}
      loading={<VideoLoading />}
      View={LessonVideoView}
    />
  );
}

function LessonVideoView({ course, lessons, index, lesson, progress }: LessonViewProps) {
  const script = useQuery(lessonVideoQuery(lesson.id));
  const video = useMemo(
    () => script.data && videoFrom(script.data.parts, lessonGuide(lesson.id)),
    [script.data, lesson.id],
  );
  const state = lessonState(progress, lesson.id);
  useRecordOpened(lesson.id, state === 'NOT_STARTED' && Boolean(video));
  const readPath = lessonPath(course.id, lesson.id);

  if (needsPremium(script.error)) {
    return (
      <MatPage
        cube="stuck"
        title="Videos are in Premium"
        text="You can read this lesson and turn its cube for free."
        actions={
          <>
            <ButtonLink to="/premium">See Premium</ButtonLink>
            <ButtonLink to={readPath} kind="secondary">
              Read this lesson
            </ButtonLink>
          </>
        }
      />
    );
  }

  if (isUnavailable(script.error)) {
    return (
      <MatPage
        cube="lostCorner"
        title="This lesson has no video"
        text="It has no moves to show, so you can only read it."
        actions={<ButtonLink to={readPath}>Read this lesson</ButtonLink>}
      />
    );
  }

  if (script.isError) {
    return (
      <MatPage
        cube="stuck"
        title="The video did not load"
        text="Check your connection, then load it again."
        actions={
          <>
            <Button
              loading={script.isFetching}
              loadingLabel="Loading"
              onClick={() => void script.refetch()}
            >
              Load it again
            </Button>
            <ButtonLink to={readPath} kind="secondary">
              Read this lesson
            </ButtonLink>
          </>
        }
      />
    );
  }

  if (!video) return <VideoLoading />;

  const stickers = <LessonStickers lessonCount={lessons.length} progress={progress} />;
  return (
    <main data-ground="mat" className={styles.page}>
      <TopBarEnd>
        <span className={lessonStyles.phonePlace}>
          {stickers}
          {index + 1} of {lessons.length}
        </span>
      </TopBarEnd>
      <div className={styles.head}>
        <div className={styles.names}>
          <p className={lessonStyles.place}>
            {stickers}
            <strong>{course.title}</strong>
            <span>
              Lesson {index + 1} of {lessons.length}
            </span>
          </p>
          <h1 className={styles.title}>{lesson.title}</h1>
        </div>
        <TextLink to={readPath}>Read this lesson</TextLink>
      </div>
      <VideoPlayer
        video={video}
        label={`Video: ${lesson.title}`}
        playsAtOnce={!prefersReducedMotion()}
        className={styles.player}
      />
      <LessonEnd
        courseId={course.id}
        lessonId={lesson.id}
        isDone={state === 'COMPLETED'}
        number={index + 1}
        following={lessons[index + 1]}
      />
    </main>
  );
}

function VideoLoading() {
  return (
    <main data-ground="mat" className={styles.page}>
      <h1 className="visually-hidden">Lesson</h1>
      <p role="status" className="visually-hidden">
        Loading the video
      </p>
      <div className={styles.head}>
        <Skeleton className={styles.titleShape} />
      </div>
      <Skeleton className={styles.player} />
    </main>
  );
}
