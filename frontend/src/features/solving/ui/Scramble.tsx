import { Keyboard, Settings, SkipForward, Timer } from 'lucide-react';
import { Link } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { Button, Skeleton, StatusMessage } from '@/shared/ui';

import type { ScrambleState } from '../model/useScrambles';
import styles from './Scramble.module.css';

interface ScrambleProps {
  scramble: ScrambleState;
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
}

/** The moves that scramble the cube, in columns, and beside them what can be changed. */
export function Scramble({
  scramble,
  needsReload,
  onNext,
  dimmed = false,
  hasSettings = false,
  isTyping = false,
  onTyping,
  canSkip = true,
}: ScrambleProps) {
  const hasFailed = scramble.status === 'error';
  return (
    <>
      <div data-no-hold className={cx(styles.scramble, dimmed && styles.dimmed)}>
        <h2 className="visually-hidden">Scramble</h2>
        {scramble.status === 'ready' && (
          <p className={styles.moves}>
            {scramble.moves.split(' ').map((move, index) => (
              <span key={index}>{move} </span>
            ))}
          </p>
        )}
        {scramble.status === 'loading' && (
          <div className={cx(styles.moves, styles.shapes)}>
            <p role="status" className="visually-hidden">
              Preparing the scramble
            </p>
            {Array.from({ length: 20 }, (_, index) => (
              <Skeleton key={index} />
            ))}
          </div>
        )}
        {hasFailed && (
          <StatusMessage tone="error" className={styles.failure}>
            {needsReload
              ? 'There is no scramble. Load the page again to get one.'
              : 'The scramble could not be prepared. The clock starts when there is one.'}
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
            {needsReload ? 'Load the page again' : 'Try again'}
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
                Next <span className={styles.long}>scramble</span>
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
                Use <span className={styles.long}>the</span> clock
              </span>
            ) : (
              'Type times'
            )}
          </button>
        )}
        {hasSettings && (
          <Link to="/settings" aria-label="Timer settings" className={styles.tool}>
            <Settings aria-hidden="true" size={18} />
            Settings
          </Link>
        )}
      </div>
    </>
  );
}
