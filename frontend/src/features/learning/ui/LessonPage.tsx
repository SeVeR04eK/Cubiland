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
  const stickers = <LessonStickers lessonCount={lessons.length} progress={progress} />;
  const state = lessonState(progress, lesson.id);
  useRecordOpened(lesson.id, state === 'NOT_STARTED');

  return (
    <>
      <TopBarEnd>
        <span className={styles.phonePlace}>
          {stickers}
          {index + 1} of {lessons.length}
        </span>
      </TopBarEnd>
      <LessonReading
        lesson={lesson}
        videoPath={lessonVideoPath(course.id, lesson.id)}
        place={
          <>
            {stickers}
            <strong>{course.title}</strong>
            <span>
              Lesson {index + 1} of {lessons.length}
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
