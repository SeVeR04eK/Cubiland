import { Trans } from '@lingui/react/macro';
import { useParams } from 'react-router';

import { Skeleton, TopBarEnd } from '@/shared/ui';

import { lessonState, lessonVideoPath } from '../lib/course';
import { useRecordOpened } from '../model/useRecordOpened';
import { LessonEnd } from './LessonEnd';
import { LessonLoader, type LessonViewProps } from './LessonLoader';
import styles from './LessonPage.module.css';
import { LessonPlayerLoading } from './LessonPlayer';
import { LessonReading } from './LessonReading';
import { LessonStickers } from './LessonStickers';

/** One lesson to read and complete, beside a cube that shows its moves. */
export function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams();
  return (
    <LessonLoader
      // The next lesson does not begin with the state of this one.
      key={lessonId}
      courseId={courseId}
      lessonId={lessonId}
      loading={<LessonLoading />}
      View={LessonView}
    />
  );
}

function LessonView({ course, lessons, index, lesson, progress }: LessonViewProps) {
  const [number, count] = [index + 1, lessons.length];
  const stickers = <LessonStickers lessonCount={lessons.length} progress={progress} />;
  const state = lessonState(progress, lesson.id);
  useRecordOpened(lesson.id, state === 'NOT_STARTED');

  return (
    <>
      <TopBarEnd>
        <span className={styles.phonePlace}>
          {stickers}
          <Trans>
            {number} of {count}
          </Trans>
        </span>
      </TopBarEnd>
      <LessonReading
        lesson={lesson}
        videoPath={lessonVideoPath(course.id, lesson.id)}
        place={
          <>
            {stickers}
            <strong lang="en">{course.title}</strong>
            <span>
              <Trans>
                Lesson {number} of {count}
              </Trans>
            </span>
          </>
        }
      >
        <LessonEnd
          courseId={course.id}
          lessonId={lesson.id}
          isDone={state === 'COMPLETED'}
          number={index + 1}
          following={lessons[index + 1]}
        />
      </LessonReading>
    </>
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
        <h1 className="visually-hidden">
          <Trans>Lesson</Trans>
        </h1>
        <p role="status" className="visually-hidden">
          <Trans>Loading the lesson</Trans>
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
