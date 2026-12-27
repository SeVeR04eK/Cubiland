import { Trans } from '@lingui/react/macro';
import { useMemo } from 'react';

import type { TimerLocationState } from '@/features/solving';
import { splitMoves } from '@/shared/lib/cubeState';
import { dailyScramble } from '@/shared/lib/dailyScramble';
import { aboutFamousSolve } from '@/shared/lib/famousSolves';
import { useToday } from '@/shared/lib/useToday';
import { ButtonLink, CubeNet } from '@/shared/ui';

import styles from './TodaysScramble.module.css';

/** The scramble of a famous solve, another one each day. */
export function TodaysScramble() {
  const today = useToday();
  const { moves, state, solve } = useMemo(() => dailyScramble(new Date(today)), [today]);
  const timer: TimerLocationState = { scramble: moves };

  return (
    <section aria-labelledby="todays-scramble" className={styles.scramble}>
      <h2 id="todays-scramble" className={styles.heading}>
        <Trans>Today’s scramble</Trans>
      </h2>
      <p className={styles.about}>{aboutFamousSolve(solve)}</p>
      <p className={styles.moves}>
        {splitMoves(moves).map((move, index) => (
          // The spaces are for screen readers and for copying.
          <span key={index}>{move} </span>
        ))}
      </p>
      <ButtonLink to="/timer" state={timer} kind="secondary" size="small" className={styles.action}>
        <Trans>Time it now</Trans>
      </ButtonLink>
      <CubeNet state={state} className={styles.net} />
    </section>
  );
}
