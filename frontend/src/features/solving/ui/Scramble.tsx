import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Keyboard, Settings, SkipForward, Timer } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { type Puzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { Button, Skeleton, StatusMessage } from '@/shared/ui';

import type { ScrambleProgress } from '../lib/scrambleProgress';
import type { ScrambleState } from '../model/useScrambles';
import { CubeGuide } from './CubeGuide';
import styles from './Scramble.module.css';

/** About how many moves the scrambles of a cube have. */
const MOVE_COUNTS: Record<Puzzle, number> = { CUBE_2: 11, CUBE_3: 20, CUBE_4: 45 };

interface ScrambleProps {
  scramble: ScrambleState;
  puzzle?: Puzzle;
  /** The generator works only after the page is loaded again. */
  needsReload: boolean;
  onNext: () => void;
  /** Steps back while something else is asked. */
  dimmed?: boolean;
  /** Leads to the timer settings. */
  hasSettings?: boolean;
  /** Whether times are typed in, and the way to change that. */
  isTyping?: boolean;
  onTyping?: (isTyping: boolean) => void;
  /** Whether there can be another scramble instead of this one. */
  canSkip?: boolean;
  /** How far the connected cube is; null without one. */
  progress?: ScrambleProgress | null;
  /** Another tool, after the others that change how solves are timed. */
  tool?: ReactNode;
}

/** The moves that scramble the cube, in columns, and beside them what can be changed. */
export function Scramble({
  scramble,
  puzzle = USUAL_PUZZLE,
  needsReload,
  onNext,
  dimmed = false,
  hasSettings = false,
  isTyping = false,
  onTyping,
  canSkip = true,
  progress = null,
  tool,
}: ScrambleProps) {
  const hasFailed = scramble.status === 'error';
  const isLong = MOVE_COUNTS[puzzle] > 25;
  return (
    <>
      <div
        data-no-hold
        className={cx(styles.scramble, dimmed && styles.dimmed, isLong && styles.many)}
      >
        <h2 className="visually-hidden">
          <Trans>Scramble</Trans>
        </h2>
        {scramble.status === 'ready' && (
          <p className={styles.moves}>
            {scramble.moves.split(' ').map((move, index) => (
              <span
                key={index}
                className={cx(
                  progress && index < progress.done && styles.done,
                  progress?.wayBack?.length === 0 && index === progress.done && styles.next,
                )}
              >
                {move}{' '}
              </span>
            ))}
          </p>
        )}
        {scramble.status === 'ready' && progress && <CubeGuide progress={progress} />}
        {scramble.status === 'loading' && isLong && (
          <p role="status" className={styles.wait}>
            <Trans>Preparing the scramble. The first one for this cube takes a few seconds.</Trans>
          </p>
        )}
        {scramble.status === 'loading' && !isLong && (
          <div className={cx(styles.moves, styles.shapes)}>
            <p role="status" className="visually-hidden">
              <Trans>Preparing the scramble</Trans>
            </p>
            {Array.from({ length: MOVE_COUNTS[puzzle] }, (_, index) => (
              <Skeleton key={index} />
            ))}
          </div>
        )}
        {hasFailed && (
          <StatusMessage tone="error" className={styles.failure}>
            {needsReload
              ? t`There is no scramble. Load the page again to get one.`
              : t`The scramble could not be prepared. The clock starts when there is one.`}
          </StatusMessage>
        )}
      </div>
      <div className={styles.tools}>
        {hasFailed ? (
          <Button
            kind="secondary"
            size="small"
            onClick={needsReload ? () => window.location.reload() : onNext}
          >
            {needsReload ? t`Load the page again` : t`Try again`}
          </Button>
        ) : (
          canSkip && (
            <Button
              kind="secondary"
              size="small"
              icon={<SkipForward size={18} />}
              aria-disabled={scramble.status === 'loading'}
              onClick={() => scramble.status === 'ready' && onNext()}
            >
              <span>
                <Trans>
                  Next <span className={styles.long}>scramble</span>
                </Trans>
              </span>
            </Button>
          )
        )}
        {onTyping && (
          <button type="button" className={styles.tool} onClick={() => onTyping(!isTyping)}>
            {isTyping ? (
              <Timer aria-hidden="true" size={18} />
            ) : (
              <Keyboard aria-hidden="true" size={18} />
            )}
            {isTyping ? (
              <span>
                <Trans>
                  Use <span className={styles.long}>the</span> clock
                </Trans>
              </span>
            ) : (
              t`Type times`
            )}
          </button>
        )}
        {tool}
        {hasSettings && (
          <Link to="/settings" aria-label={t`Timer settings`} className={styles.tool}>
            <Settings aria-hidden="true" size={18} />
            <Trans>Settings</Trans>
          </Link>
        )}
      </div>
    </>
  );
}
