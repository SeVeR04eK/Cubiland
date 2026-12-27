import { Trans } from '@lingui/react/macro';
import { ChevronDown, Pencil, Plus } from 'lucide-react';

import { puzzleName, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { usePopover } from '@/shared/lib/usePopover';

import type { SolveSession } from '../api/types';
import { SessionChoices } from './SessionChoices';
import styles from './SessionPicker.module.css';

interface SessionPickerProps {
  sessions: readonly SolveSession[];
  current: SolveSession;
  /** How many solves the current one has, with those that are not saved yet. */
  total: number | undefined;
  onSelect: (sessionId: string) => void;
  /** Opens the sessions, to begin a new one or to change those there are. */
  onManage: (intent: 'new' | 'change') => void;
}

/** The name of the session, from which the other ones hang. A phone shows all of them at once. */
export function SessionPicker({
  sessions,
  current,
  total,
  onSelect,
  onManage,
}: SessionPickerProps) {
  const isPhone = usePhoneLayout();
  const { open, setOpen, rootRef, handleBlur, toggleRef, id, presence } = usePopover();
  const { ref: menuRef, present, state } = presence;

  const label = (
    <>
      <span className={styles.label} title={current.name}>
        {current.name}
      </span>{' '}
      {current.puzzle !== USUAL_PUZZLE && (
        <span className={styles.cube}>{puzzleName(current.puzzle)}</span>
      )}
      <ChevronDown aria-hidden="true" size={20} className={styles.chevron} />
    </>
  );
  if (isPhone) {
    return (
      <h2 className={styles.root}>
        <button
          type="button"
          aria-haspopup="dialog"
          className={styles.toggle}
          onClick={() => onManage('change')}
        >
          {label}
        </button>
      </h2>
    );
  }

  function select(sessionId: string) {
    setOpen(false);
    onSelect(sessionId);
  }

  function manage(intent: 'new' | 'change') {
    setOpen(false);
    onManage(intent);
  }

  return (
    <div ref={rootRef} className={styles.root} onBlur={handleBlur}>
      <h2 className={styles.heading}>
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls={id}
          className={styles.toggle}
          onClick={() => setOpen(!open)}
        >
          {label}
        </button>
      </h2>
      {present && (
        <div ref={menuRef} id={id} data-state={state} inert={!open} className={styles.menu}>
          <SessionChoices
            sessions={sessions.map((session) =>
              session.id === current.id
                ? { ...session, solve_count: total ?? session.solve_count }
                : session,
            )}
            currentId={current.id}
            onSelect={select}
          />
          <button type="button" className={styles.action} onClick={() => manage('new')}>
            <Plus aria-hidden="true" size={20} />
            <Trans>New session</Trans>
          </button>
          <button type="button" className={styles.action} onClick={() => manage('change')}>
            <Pencil aria-hidden="true" size={18} />
            <Trans>Rename, move or delete</Trans>
          </button>
        </div>
      )}
    </div>
  );
}
