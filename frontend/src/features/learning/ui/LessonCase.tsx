import { Trans } from '@lingui/react/macro';
import { Play } from 'lucide-react';

import { CubePicture } from '@/features/algorithms';
import { cx } from '@/shared/lib/cx';
import { spacedMoves } from '@/shared/lib/cubeState';

import type { LessonMove } from '../lib/moves';
import styles from './LessonCase.module.css';

interface LessonCaseProps {
  moves: LessonMove[];
  text: string;
  /** Whether it begins with another cube than the cases beside it. */
  hasPicture: boolean;
  /** Whether the picture shows the last layer from above. */
  fromAbove: boolean | undefined;
  /** Whether the cube beside the text shows it. */
  isShown: boolean;
  onShow: () => void;
}

/** A case in the text of a lesson, with its picture. Its moves can be played on the cube. */
export function LessonCase({
  moves,
  text,
  hasPicture,
  fromAbove,
  isShown,
  onShow,
}: LessonCaseProps) {
  const notation = moves.map(({ move }) => move).join(' ');
  return (
    <div className={cx(styles.case, hasPicture && styles.withPicture)}>
      {hasPicture && (
        <div className={cx(styles.picture, fromAbove && styles.fromAbove)}>
          <CubePicture
            cube={moves[0]!.state}
            moves={notation}
            fromAbove={fromAbove}
            chosen={isShown}
          />
        </div>
      )}
      <button
        type="button"
        aria-current={isShown ? 'true' : undefined}
        className={styles.moves}
        onClick={onShow}
      >
        <Play size={16} aria-hidden="true" className={styles.icon} />
        <span>
          <span className="visually-hidden">
            <Trans>Play</Trans>
          </span>{' '}
          {spacedMoves(notation)}
        </span>
      </button>
      <p className={styles.text}>{text}</p>
    </div>
  );
}
