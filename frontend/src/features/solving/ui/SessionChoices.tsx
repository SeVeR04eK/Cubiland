import { Check } from 'lucide-react';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { puzzleName, USUAL_PUZZLE } from '@/shared/lib/puzzles';

import type { SolveSession } from '../api/types';
import { byFolder } from '../lib/folders';
import { Folder } from './Folder';
import styles from './SessionChoices.module.css';

interface SessionChoicesProps {
  sessions: readonly SolveSession[];
  currentId: string | undefined;
  onSelect: (sessionId: string) => void;
}

/** The sessions in a menu, with their solves. A check marks the current one. */
export function SessionChoices({ sessions, currentId, onSelect }: SessionChoicesProps) {
  const { loose, folders } = byFolder(sessions);
  const choiceOf = (session: SolveSession) => (
    <SessionChoice
      key={session.id}
      session={session}
      isCurrent={session.id === currentId}
      onSelect={onSelect}
    />
  );
  return (
    <ul className={styles.sessions}>
      {loose.map(choiceOf)}
      {folders.map(({ name, sessions: inside }) => (
        <li key={name}>
          <Folder
            name={name}
            count={inside.length}
            startsOpen={inside.some(({ id }) => id === currentId)}
          >
            <ul className={styles.inside}>{inside.map(choiceOf)}</ul>
          </Folder>
        </li>
      ))}
    </ul>
  );
}

interface SessionChoiceProps extends Pick<SessionChoicesProps, 'onSelect'> {
  session: SolveSession;
  isCurrent: boolean;
}

function SessionChoice({ session, isCurrent, onSelect }: SessionChoiceProps) {
  const { id, name, puzzle, solve_count } = session;
  return (
    <li>
      <button
        type="button"
        aria-current={isCurrent || undefined}
        className={cx(styles.session, isCurrent && styles.current)}
        onClick={() => onSelect(id)}
      >
        <span className={styles.name} title={name}>
          {name}
        </span>{' '}
        <span className={styles.count}>
          {puzzle !== USUAL_PUZZLE && `${puzzleName(puzzle)}, `}
          {countOf(solve_count, 'solve')}
        </span>
        <span aria-hidden="true" className={styles.check}>
          {isCurrent && <Check size={20} strokeWidth={3} />}
        </span>
      </button>
    </li>
  );
}
