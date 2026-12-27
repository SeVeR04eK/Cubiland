import { t } from '@lingui/core/macro';

import type { Algorithm } from '@/features/algorithms';
import { splitMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';

import styles from './Moves.module.css';

interface MovesProps {
  algorithm: Algorithm;
  /** To read from while the hands do them. */
  large?: boolean;
}

/** The moves of a case in columns, so that the eye finds its place again. */
export function Moves({ algorithm, large = false }: MovesProps) {
  return (
    <p
      aria-label={t`The moves of ${algorithm.name}`}
      className={cx(styles.moves, large && styles.large)}
    >
      {splitMoves(algorithm.moves).map((move, position) => (
        <span key={position}>{move} </span>
      ))}
    </p>
  );
}
