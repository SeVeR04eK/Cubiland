import type { ReactNode, Ref } from 'react';

import { Scramble, type useScrambles } from '@/features/solving';
import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { CubeNet } from '@/shared/ui';

import styles from './ScrambleStage.module.css';

interface ScrambleStageProps {
  scrambles: ReturnType<typeof useScrambles>;
  title: string;
  titleRef?: Ref<HTMLHeadingElement>;
  /** What to do with the scrambled cube. */
  children: ReactNode;
}

/** A scramble to set up, the cube that it gives, and what to do with that cube. */
export function ScrambleStage({
  scrambles: { scramble, needsReload, next },
  title,
  titleRef,
  children,
}: ScrambleStageProps) {
  const moves = scramble.status === 'ready' ? scramble.moves : null;
  return (
    <div className={styles.stage}>
      <Scramble scramble={scramble} needsReload={needsReload} onNext={next} canSkip={false} />
      <CubeNet
        state={moves ? cubeStateFromMoves(moves) : SOLVED_CUBE}
        className={cx(styles.net, moves === null && styles.unknown)}
      />
      <div className={styles.task}>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          {title}
        </h1>
        {children}
      </div>
    </div>
  );
}
