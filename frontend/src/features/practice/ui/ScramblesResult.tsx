import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import type { TimerLocationState } from '@/features/solving';
import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { ButtonLink, CubeNet, TextLink } from '@/shared/ui';

import type { DrillName } from '../api/types';
import { type Drill, drillPath } from '../lib/drills';
import type { FinishedDrill, ScrambleAttempt } from '../model/finishedDrill';
import { ResultFrame } from './ResultFrame';
import styles from './ScramblesResult.module.css';

interface ResultTexts {
  /** What to do with it the next time. */
  advice: (attempts: ScrambleAttempt[]) => string;
  succeeded: string;
  failed: string;
  again: string;
}

const WHITE_CROSS: ResultTexts = {
  advice: (attempts) => {
    const stops = attempts.filter(({ succeeded }) => !succeeded).length;
    if (stops === 0) return t`Next time, look for the first corner while you plan the cross.`;
    return stops === 1
      ? t`Set up the red one again and find the turn where your plan ended.`
      : t`Set up the red ones again and find the turn where your plan ended.`;
  },
  succeeded: t`Built in one go`,
  failed: t`Stopped on the way`,
  again: t`Three new scrambles`,
};

const SLOW_SOLVE: ResultTexts = {
  advice: ([attempt]) =>
    attempt?.succeeded
      ? t`Keep this speed until it feels easy, then turn a little faster.`
      : t`Turn slower the next time. The pauses matter here, the time does not.`,
  succeeded: t`Solved without a stop`,
  failed: t`Solved with stops`,
  again: t`Another slow solve`,
};

const TEXTS: Partial<Record<DrillName, ResultTexts>> = { WHITE_CROSS, SLOW_SOLVE };

interface ScramblesResultProps {
  drill: Drill;
  finished: FinishedDrill<ScrambleAttempt>;
}

/** The scrambles of a drill, to set up again. */
export function ScramblesResult({ drill, finished }: ScramblesResultProps) {
  const { attempts } = finished;
  const texts = TEXTS[drill.name] ?? SLOW_SOLVE;

  return (
    <ResultFrame
      drill={drill}
      finished={finished}
      advice={texts.advice(attempts)}
      actions={
        <>
          <ButtonLink to={drillPath(drill.slug, 'run')} replace>
            {texts.again}
          </ButtonLink>
          <ButtonLink to={drillPath(drill.slug)} replace kind="secondary">
            <Trans>All drills</Trans>
          </ButtonLink>
        </>
      }
    >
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
                  <Trans>Solve it against the clock</Trans>
                </TextLink>
              )}
            </div>
          </li>
        ))}
      </ol>
    </ResultFrame>
  );
}
