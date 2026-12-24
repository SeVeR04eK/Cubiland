import { splitMoves } from '@/shared/lib/cubeState';
import { ButtonLink } from '@/shared/ui';

import styles from './TodaysScramble.module.css';

/** The moves of the cube on the mat, and the way to the timer with them. */
export function TodaysScramble({ moves }: { moves: string }) {
  return (
    <section aria-labelledby="todays-scramble" className={styles.scramble}>
      <div className={styles.text}>
        <h2 id="todays-scramble" className={styles.title}>
          Today’s scramble
        </h2>
        <p className={styles.moves}>
          {splitMoves(moves).map((move, index) => (
            // The spaces are for screen readers and for copying.
            <span key={index}>{move} </span>
          ))}
        </p>
      </div>
      <ButtonLink to="/timer" state={{ scramble: moves }} kind="secondary">
        Time it now
      </ButtonLink>
    </section>
  );
}
