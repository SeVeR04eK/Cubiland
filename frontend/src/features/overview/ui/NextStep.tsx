import {
  coursePath,
  lessonGuide,
  lessonPath,
  LessonStickers,
  startLabel,
} from '@/features/learning';
import { SOLVED_CUBE } from '@/shared/lib/cubeState';
import { ButtonLink, Cube, Skeleton } from '@/shared/ui';

import type { Overview } from '../model/useOverview';
import styles from './NextStep.module.css';

const TIMER = (
  <ButtonLink to="/timer" kind="secondary">
    <span className={styles.largeOnly}>Time a solve</span>
    <span className={styles.phoneOnly}>Timer</span>
  </ButtonLink>
);

/** The lesson to go on with, and its cube. */
export function NextStep(learning: Overview['learning']) {
  const { isLoading, entries, entry, next, objective, instead } = learning;
  if (isLoading) return <NextStepLoading label="Loading your lessons" />;
  if (instead) return <StepInstead {...instead} />;

  // Without the lessons, the next one is only an id.
  const progress = next || !entry?.progress?.next_lesson_id ? entry?.progress : undefined;
  const cube = next ? lessonGuide(next.id).cube : { state: SOLVED_CUBE };
  let title = 'Ready for a solve?';
  let text = 'There are no lessons at the moment. The timer is always open.';
  let actions = <ButtonLink to="/timer">Time a solve</ButtonLink>;

  if (!entries) {
    title = 'Your lessons did not load';
    text = 'Your progress is safe. Until they are here, you can still time a solve.';
  } else if (entry && !progress) {
    title = entry.course.title;
    text = 'Where you are in this course did not load. Your progress is safe.';
    actions = (
      <>
        <ButtonLink to={coursePath(entry.course.id)}>Open the course</ButtonLink>
        {TIMER}
      </>
    );
  } else if (entry && progress && !next) {
    title = 'Every lesson is done';
    text = 'You know the whole course. From here, every solve makes you faster.';
    actions = (
      <>
        <ButtonLink to="/timer">Time a solve</ButtonLink>
        <ButtonLink to={coursePath(entry.course.id)} kind="secondary">
          <span className={styles.largeOnly}>See the course</span>
          <span className={styles.phoneOnly}>Course</span>
        </ButtonLink>
      </>
    );
  } else if (entry && progress && next) {
    const label = startLabel(progress, next);
    title = next.title;
    text = objective ?? '';
    actions = (
      <>
        <ButtonLink to={lessonPath(entry.course.id, next.id)}>
          {label === 'Start'
            ? `Start lesson ${entry.lessons.indexOf(next) + 1}`
            : 'Continue lesson'}
        </ButtonLink>
        {TIMER}
        <ButtonLink to={coursePath(entry.course.id)} kind="secondary">
          Browse course
        </ButtonLink>
      </>
    );
  }

  return (
    <div data-ground="mat" className={styles.mat}>
      <div className={styles.about}>
        {entry && progress && (
          <div className={styles.course}>
            <LessonStickers
              lessonCount={progress.lesson_count}
              progress={progress}
              className={styles.stickers}
            />
            <p className={styles.courseText}>
              <span className={styles.courseTitle}>{entry.course.title}</span>
              {next
                ? `Lesson ${entry.lessons.indexOf(next) + 1} of ${progress.lesson_count}`
                : `${progress.lesson_count} of ${progress.lesson_count} done`}
            </p>
          </div>
        )}
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{text}</p>
        <div className={styles.actions}>{actions}</div>
      </div>
      <div className={styles.picture}>
        <Cube {...cube} shadow className={styles.cube} />
      </div>
    </div>
  );
}

/** What fits someone who can solve a cube already. */
function StepInstead({ title, text, link, cube }: NonNullable<Overview['learning']['instead']>) {
  return (
    <div data-ground="mat" className={styles.mat}>
      <div className={styles.about}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{text}</p>
        <div className={styles.actions}>
          <ButtonLink to={link.to} state={link.state}>
            {link.label}
          </ButtonLink>
          {link.to !== '/timer' && TIMER}
        </div>
      </div>
      <div className={styles.picture}>
        <Cube {...cube} shadow className={styles.cube} />
      </div>
    </div>
  );
}

export function NextStepLoading({ label }: { label: string }) {
  return (
    <div data-ground="mat" className={styles.mat}>
      <p role="status" className="visually-hidden">
        {label}
      </p>
      <div className={styles.about}>
        <div className={styles.course}>
          <Skeleton className={styles.stickersShape} />
          <Skeleton width={124} height={24} />
        </div>
        <Skeleton className={styles.titleShape} />
        <Skeleton className={styles.leadShape} />
        <div className={styles.actions}>
          <Skeleton className={styles.actionShape} />
          <Skeleton className={styles.timerShape} />
          <Skeleton className={styles.actionShape} />
        </div>
      </div>
    </div>
  );
}
