import { Navigate, useParams } from 'react-router';

import type { LoginLocationState } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import type { TimerLocationState } from '@/features/solving';
import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, CubeNet, StatusMessage, TextLink } from '@/shared/ui';

import type { DrillName } from '../api/types';
import { type Drill, drillOf, drillPath } from '../lib/drills';
import { type FinishedDrill, type ScrambleAttempt, useFinishedDrill } from '../model/finishedDrill';
import { useSaveResult } from '../model/useSaveResult';
import styles from './DrillResultPage.module.css';

interface ResultTexts {
  /** What to do with it the next time. */
  advice: (attempts: ScrambleAttempt[]) => string;
  succeeded: string;
  failed: string;
  again: string;
}

const TEXTS: Partial<Record<DrillName, ResultTexts>> = {
  WHITE_CROSS: {
    advice: (attempts) => {
      const stops = attempts.filter(({ succeeded }) => !succeeded).length;
      if (stops === 0) return 'Next time, look for the first corner while you plan the cross.';
      return stops === 1
        ? 'Set up the red one again and find the turn where your plan ended.'
        : 'Set up the red ones again and find the turn where your plan ended.';
    },
    succeeded: 'Built in one go',
    failed: 'Stopped on the way',
    again: 'Three new scrambles',
  },
  SLOW_SOLVE: {
    advice: ([attempt]) =>
      attempt?.succeeded
        ? 'Keep this speed until it feels easy, then turn a little faster.'
        : 'Turn slower the next time. The pauses matter here, the time does not.',
    succeeded: 'Solved without a stop',
    failed: 'Solved with stops',
    again: 'Another slow solve',
  },
};

/** How a drill went. It opens at the end of the drill. */
export function DrillResultPage() {
  const drill = drillOf(useParams().drill);
  usePageTitle(drill ? `${drill.title}: result` : 'Practice');
  const finished = useFinishedDrill(drill);
  const texts = drill && TEXTS[drill.name];

  if (!drill || !texts || !finished) {
    return <Navigate to={drill ? drillPath(drill.slug) : '/practice'} replace />;
  }
  return <Result drill={drill} texts={texts} finished={finished} />;
}

interface ResultProps {
  drill: Drill;
  texts: ResultTexts;
  finished: FinishedDrill;
}

function Result({ drill, texts, finished }: ResultProps) {
  const { result, attempts, userId } = finished;
  const decimals = useTimeDecimals();
  const { isSaving, hasFailed, save } = useSaveResult(finished);

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <div>
          <h1 className={styles.title}>{drill.outcome(result, decimals)}</h1>
          <p className={styles.advice}>{texts.advice(attempts)}</p>
        </div>
        <div className={styles.actions}>
          <ButtonLink to={drillPath(drill.slug, 'run')} replace>
            {texts.again}
          </ButtonLink>
          <ButtonLink to={drillPath(drill.slug)} replace kind="secondary">
            All drills
          </ButtonLink>
        </div>
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        {hasFailed && (
          <div className={styles.unsaved}>
            <StatusMessage tone="error">This result is not saved yet.</StatusMessage>
            <Button
              kind="secondary"
              size="small"
              loading={isSaving}
              loadingLabel="Saving"
              onClick={save}
            >
              Save it again
            </Button>
          </div>
        )}
        <ol className={cx(styles.attempts, attempts.length === 1 && styles.single)}>
          {attempts.map(({ moves, succeeded }) => (
            <li key={moves} className={styles.attempt}>
              <CubeNet state={cubeStateFromMoves(moves)} className={styles.net} />
              <div>
                <h2 className={cx(styles.how, !succeeded && styles.failed)}>
                  {succeeded ? texts.succeeded : texts.failed}
                </h2>
                <p className={styles.moves}>{moves}</p>
                {attempts.length === 1 && (
                  <TextLink to="/timer" state={{ scramble: moves } satisfies TimerLocationState}>
                    Solve it against the clock
                  </TextLink>
                )}
              </div>
            </li>
          ))}
        </ol>
        {userId === null && <AccountNote slug={drill.slug} />}
      </div>
    </main>
  );
}

function AccountNote({ slug }: { slug: string }) {
  const state: LoginLocationState = { from: drillPath(slug) };
  return (
    <section className={styles.note}>
      <h2 className={styles.how}>This result is not saved</h2>
      <p className={styles.noteText}>
        You lose it when you leave Cubiland. With a free account, each drill shows how it went the
        last time.
      </p>
      <div className={styles.noteActions}>
        <ButtonLink to="/register" state={state} kind="secondary" size="small">
          Create account
        </ButtonLink>
        <TextLink to="/login" state={state}>
          Sign in
        </TextLink>
      </div>
    </section>
  );
}
