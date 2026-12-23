import type { ReactNode } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { cx } from '@/shared/lib/cx';

import type { TimedSolve } from '../api/types';
import { formatResult } from '../lib/formatTime';
import styles from './Timer.module.css';

interface SessionPanelProps {
  name: string;
  /** Newest first. They may be only the last ones of the session. */
  solves: TimedSolve[];
  /** All solves of the session; unknown while they load. */
  total?: number;
  /** Marks solves that are not saved. */
  isUnsaved?: (solve: TimedSolve) => boolean;
  /** The user's fastest solve ever, which may be among these. */
  personalBestId?: string;
  /** The averages, shown under the solves. */
  averages?: ReactNode;
  /** Button in the panel's corner. */
  action?: ReactNode;
  /** Shown in place of the solves, for example when they could not be loaded. */
  message?: ReactNode;
  /** Shown under the solves. */
  note?: ReactNode;
}

/** The solves of the current session, numbered and with the newest first. */
export function SessionPanel({
  name,
  solves,
  total,
  isUnsaved,
  personalBestId,
  averages,
  action,
  message,
  note,
}: SessionPanelProps) {
  const decimals = useTimeDecimals();

  return (
    <section aria-label="This session" className={cx(styles.panel, styles.session)}>
      <div className={styles.sessionHeading}>
        <h2 className={cx(styles.label, styles.sessionLabel)}>
          <span className={styles.sessionName}>{name}</span>
          {total !== undefined && <span>{` · ${total} ${total === 1 ? 'solve' : 'solves'}`}</span>}
        </h2>
        {action}
      </div>
      {message ??
        (solves.length === 0 ? (
          <p className={styles.empty}>Ready to begin a solve. Your times will appear here.</p>
        ) : (
          <>
            <ol className={styles.tiles}>
              {solves.map((solve, index) => (
                <li key={solve.id} className={styles.tile}>
                  {total !== undefined && <span className={styles.number}>#{total - index}</span>}
                  <span className={styles.tileTime}>{formatResult(solve, decimals)}</span>
                  {solve.id === personalBestId && (
                    <abbr title="Personal best" className={styles.personalBest}>
                      PB
                    </abbr>
                  )}
                  {isUnsaved?.(solve) && <span className={styles.unsavedTag}>Not saved</span>}
                </li>
              ))}
            </ol>
            {averages}
          </>
        ))}
      {note && <div className={styles.note}>{note}</div>}
    </section>
  );
}
