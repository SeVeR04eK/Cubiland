import { Check } from 'lucide-react';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';

import type { SolveSession } from '../api/types';
import styles from './SessionChoices.module.css';

interface SessionChoicesProps {
  sessions: readonly SolveSession[];
  currentId: string | undefined;
  onSelect: (sessionId: string) => void;
}

/** The sessions in a menu, with their solves. A check marks the current one. */
export function SessionChoices({ sessions, currentId, onSelect }: SessionChoicesProps) {
  return (
    <ul className={styles.sessions}>
      {sessions.map(({ id, name, solve_count }) => {
        const isCurrent = id === currentId;
        return (
          <li key={id}>
            <button
              type="button"
              aria-current={isCurrent || undefined}
              className={cx(styles.session, isCurrent && styles.current)}
              onClick={() => onSelect(id)}
            >
              <span className={styles.name} title={name}>
                {name}
              </span>{' '}
              <span className={styles.count}>{countOf(solve_count, 'solve')}</span>
              <span aria-hidden="true" className={styles.check}>
                {isCurrent && <Check size={20} strokeWidth={3} />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
