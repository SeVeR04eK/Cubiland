import { ChevronDown } from 'lucide-react';

import { SessionChoices, type SolveSession } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { usePopover } from '@/shared/lib/usePopover';
import { Filter } from '@/shared/ui';

import styles from './SessionFilters.module.css';

/** With more sessions than this, a menu holds the others. */
const MOST_BESIDE = 3;

interface SessionFiltersProps {
  /** Newest first. */
  sessions: SolveSession[];
  /** Missing for all sessions. */
  chosen: SolveSession | undefined;
  /** With null for all sessions. */
  onSelect: (sessionId: string | null) => void;
}

/** Narrows the statistics down to one session. */
export function SessionFilters({ sessions, chosen, onSelect }: SessionFiltersProps) {
  let beside = sessions;
  if (sessions.length > MOST_BESIDE) {
    beside = sessions.slice(0, MOST_BESIDE - 1);
    // The chosen one is always seen.
    if (chosen && !beside.includes(chosen)) beside = [...beside.slice(0, -1), chosen];
  }
  const others = sessions.filter((session) => !beside.includes(session));

  return (
    <div role="group" aria-label="Session" className={styles.filters}>
      <Filter selected={!chosen} onSelect={() => onSelect(null)}>
        All<span className={styles.largeOnly}> sessions</span>
      </Filter>
      {beside.map((session) => (
        <Filter
          key={session.id}
          selected={session.id === chosen?.id}
          className={styles.session}
          onSelect={() => onSelect(session.id)}
        >
          <span title={session.name}>{session.name}</span>
        </Filter>
      ))}
      {others.length > 0 && <OtherSessions sessions={others} onSelect={onSelect} />}
    </div>
  );
}

function OtherSessions({ sessions, onSelect }: Pick<SessionFiltersProps, 'sessions' | 'onSelect'>) {
  const { open, setOpen, rootRef, handleBlur, toggleRef, id, presence } = usePopover();
  const { ref: menuRef, present, state } = presence;

  return (
    <div ref={rootRef} className={styles.others} onBlur={handleBlur}>
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className={cx(styles.toggle, open && styles.open)}
        onClick={() => setOpen(!open)}
      >
        {sessions.length} more
        <ChevronDown aria-hidden="true" size={18} className={styles.chevron} />
      </button>
      {present && (
        <div ref={menuRef} id={id} data-state={state} inert={!open} className={styles.menu}>
          <SessionChoices
            sessions={sessions}
            currentId={undefined}
            onSelect={(sessionId) => {
              setOpen(false);
              // The chosen session leaves the menu, and the keyboard must not get lost with it.
              toggleRef.current?.focus();
              onSelect(sessionId);
            }}
          />
        </div>
      )}
    </div>
  );
}
