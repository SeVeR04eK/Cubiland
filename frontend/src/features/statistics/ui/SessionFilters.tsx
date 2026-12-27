import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { ChevronDown } from 'lucide-react';

import { SessionChoices, type SolveSession, type SolveSource } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { type Puzzle, puzzleName } from '@/shared/lib/puzzles';
import { usePopover } from '@/shared/lib/usePopover';
import { Filter } from '@/shared/ui';

import styles from './SessionFilters.module.css';

/** With more sessions than this, a menu holds the others. */
const MOST_BESIDE = 3;

interface SessionFiltersProps {
  /** Newest first. */
  sessions: SolveSession[];
  /** The cubes that they are for. */
  puzzles: Puzzle[];
  /** The id of the chosen session, or a cube for all of its sessions. */
  chosen: SolveSource;
  onSelect: (source: SolveSource) => void;
}

/** Narrows the statistics down to one cube or one session. */
export function SessionFilters({ sessions, puzzles, chosen, onSelect }: SessionFiltersProps) {
  let beside = sessions;
  // Each cube has a filter of its own, which takes the room of a session.
  const most = Math.max(1, MOST_BESIDE + 1 - puzzles.length);
  if (sessions.length > most) {
    beside = sessions.slice(0, Math.max(1, most - 1));
    // The chosen one is always seen.
    const session = sessions.find(({ id }) => id === chosen);
    if (session && !beside.includes(session)) beside = [...beside.slice(0, -1), session];
  }
  const others = sessions.filter((session) => !beside.includes(session));

  return (
    <div role="group" aria-label={t`Session`} className={styles.filters}>
      {puzzles.map((puzzle) => (
        <Filter key={puzzle} selected={puzzle === chosen} onSelect={() => onSelect(puzzle)}>
          {puzzles.length > 1 ? (
            t`All ${puzzleName(puzzle)}`
          ) : (
            <Trans>
              All <span className={styles.largeOnly}>sessions</span>
            </Trans>
          )}
        </Filter>
      ))}
      {beside.map((session) => (
        <Filter
          key={session.id}
          selected={session.id === chosen}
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
        <Trans>{sessions.length} more</Trans>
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
