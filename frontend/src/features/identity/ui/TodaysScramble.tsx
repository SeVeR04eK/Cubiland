import { Trans } from '@lingui/react/macro';

import { type CubeState, splitMoves } from '@/shared/lib/cubeState';
import { aboutFamousSolve, type FamousSolve } from '@/shared/lib/famousSolves';
import { ButtonLink, CubeNet } from '@/shared/ui';

import styles from './TodaysScramble.module.css';

interface TodaysScrambleProps {
  moves: string;
  /** The cube after these moves. */
  state: CubeState;
  /** Whose scramble it was. */
  solve: FamousSolve;
}

/** The moves of the cube on the mat with all of its sides, and the way to the timer with them. */
export function TodaysScramble({ moves, state, solve }: TodaysScrambleProps) {
  return (
    <section aria-labelledby="todays-scramble" className={styles.scramble}>
      <div className={styles.text}>
        <h2 id="todays-scramble" className={styles.title}>
          <Trans>Today’s scramble</Trans>
        </h2>
        <p className={styles.about}>{aboutFamousSolve(solve)}</p>
        <p className={styles.moves}>
          {splitMoves(moves).map((move, index) => (
            // The spaces are for screen readers and for copying.
            <span key={index}>{move} </span>
          ))}
        </p>
      </div>
      <div className={styles.action}>
        <CubeNet state={state} className={styles.net} />
        <ButtonLink to="/timer" state={{ scramble: moves }} kind="secondary">
          <Trans>Time it now</Trans>
        </ButtonLink>
      </div>
    </section>
  );
}
