import type { LoginLocationState } from '@/features/identity';
import { courseToContinue, lessonPath, useCourseList } from '@/features/learning';
import { Button, ButtonLink, StatusMessage, WorkspacePage } from '@/shared/ui';

import { courseContents } from '../lib/learning';
import { LearningCardFrame } from './LearningCard';
import styles from './Overview.module.css';
import { PractiseCard } from './PractiseCard';
import { StatCards } from './StatCards';

const SIGN_IN_TO_TRACK = { caption: 'Sign in to track' };

/** What Cubiland offers, for a visitor. */
export function VisitorOverview() {
  return (
    <WorkspacePage title="Overview" subtitle="Learn to solve the 3×3×3, one lesson at a time.">
      <div className={styles.cards}>
        <FirstCourseCard />
        <PractiseCard>Time a 3×3×3 solve. Sign in to keep your results.</PractiseCard>
      </div>
      <StatCards
        bestSingle={SIGN_IN_TO_TRACK}
        bestAo5={SIGN_IN_TO_TRACK}
        solvesToday={SIGN_IN_TO_TRACK}
        learningStreak={SIGN_IN_TO_TRACK}
      />
      <section aria-labelledby="recent-solves" className={styles.card}>
        <h2 id="recent-solves">Recent solves</h2>
        <p>Solves you save after signing in will appear here.</p>
      </section>
    </WorkspacePage>
  );
}

function FirstCourseCard() {
  const { entries, isPending, isIncomplete, isRetrying, retry } = useCourseList();
  const entry = courseToContinue(entries ?? []);
  const firstLesson = entry?.lessons[0];

  // Lessons of another course that are missing do not matter here.
  const failed = !firstLesson && (isIncomplete || isRetrying);

  // Without buttons, because the first one would push the other aside.
  if (isPending && !isRetrying) {
    return (
      <LearningCardFrame title="Start learning">
        <p role="status">Loading courses…</p>
      </LearningCardFrame>
    );
  }

  return (
    <LearningCardFrame
      title="Start learning"
      actions={
        <>
          {entry && firstLesson && (
            <ButtonLink
              to="/login"
              state={
                { from: lessonPath(entry.course.id, firstLesson.id) } satisfies LoginLocationState
              }
            >
              Sign in to start
            </ButtonLink>
          )}
          {failed && (
            <Button kind="secondary" loading={isRetrying} onClick={retry}>
              Retry
            </Button>
          )}
          <ButtonLink to="/courses" kind="secondary">
            Browse courses
          </ButtonLink>
        </>
      }
    >
      {entry && <p>{entry.course.title}</p>}
      {failed ? (
        <StatusMessage tone="error">
          {entry ? 'The lessons could not be loaded.' : 'The courses could not be loaded.'}
        </StatusMessage>
      ) : (
        <p>{entry ? courseContents(entry) : 'Step-by-step courses, open to everyone.'}</p>
      )}
    </LearningCardFrame>
  );
}
