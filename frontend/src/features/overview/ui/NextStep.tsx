import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import {
  coursePath,
  lessonGuide,
  lessonPath,
  LessonStickers,
  isBegun,
  startLabel,
} from '@/features/learning';
import { SOLVED_CUBE } from '@/shared/lib/cubeState';
import { ButtonLink, Cube, Skeleton } from '@/shared/ui';

import type { Overview } from '../model/useOverview';
import styles from './NextStep.module.css';

const TIMER = (
  <ButtonLink to="/timer" kind="secondary">
    <span className={styles.largeOnly}>
      <Trans>Time a solve</Trans>
    </span>
    <span className={styles.phoneOnly}>
      <Trans>Timer</Trans>
    </span>
  </ButtonLink>
);

/** The lesson to go on with, and its cube. */
export function NextStep(learning: Overview['learning']) {
  const { isLoading, entries, entry, next, instead } = learning;
  if (isLoading) return <NextStepLoading label={t`Loading your lessons`} />;
  if (instead) return <StepInstead {...instead} />;

  // Without the lessons, the next one is only an id.
  const progress = next || !entry?.progress?.next_lesson_id ? entry?.progress : undefined;
  const cube = next ? lessonGuide(next.id).cube : { state: SOLVED_CUBE };
  let title = t`Ready for a solve?`;
  let text = t`There are no lessons at the moment. The timer is always open.`;
  let actions = (
    <ButtonLink to="/timer">
      <Trans>Time a solve</Trans>
    </ButtonLink>
  );

  if (!entries) {
    title = t`Your lessons did not load`;
    text = t`Your progress is safe. Until they are here, you can still time a solve.`;
  } else if (entry && !progress) {
    title = entry.course.title;
    text = t`Where you are in this course did not load. Your progress is safe.`;
    actions = (
      <>
        <ButtonLink to={coursePath(entry.course.id)}>
          <Trans>Open the course</Trans>
        </ButtonLink>
        {TIMER}
      </>
    );
  } else if (entry && progress && !next) {
    title = t`Every lesson is done`;
    text = t`You know the whole course. From here, every solve makes you faster.`;
    actions = (
      <>
        <ButtonLink to="/timer">
          <Trans>Time a solve</Trans>
        </ButtonLink>
        <ButtonLink to={coursePath(entry.course.id)} kind="secondary">
          <span className={styles.largeOnly}>
            <Trans>See the course</Trans>
          </span>
          <span className={styles.phoneOnly}>
            <Trans>Course</Trans>
          </span>
        </ButtonLink>
      </>
    );
  } else if (entry && progress && next) {
    title = next.title;
    text = next.objective;
    actions = (
      <>
        <ButtonLink to={lessonPath(entry.course.id, next.id)}>
          {isBegun(progress, next)
            ? t`Continue lesson`
            : startLabel(progress, next, entry.lessons.indexOf(next) + 1)}
        </ButtonLink>
        {TIMER}
        <ButtonLink to={coursePath(entry.course.id)} kind="secondary">
          <Trans>Browse course</Trans>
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
              <span lang="en" className={styles.courseTitle}>
                {entry.course.title}
              </span>
              {next
                ? t`Lesson ${entry.lessons.indexOf(next) + 1} of ${progress.lesson_count}`
                : t`${progress.lesson_count} of ${progress.lesson_count} done`}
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
