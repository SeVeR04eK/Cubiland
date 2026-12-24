import { Check, ChevronDown, Pencil, Plus } from 'lucide-react';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { usePopover } from '@/shared/lib/usePopover';

import type { SolveSession } from '../api/types';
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
      </span>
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
          <ul className={styles.sessions}>
            {sessions.map((session) => {
              const isCurrent = session.id === current.id;
              return (
                <li key={session.id}>
                  <button
                    type="button"
                    aria-current={isCurrent || undefined}
                    className={cx(styles.session, isCurrent && styles.current)}
                    onClick={() => select(session.id)}
                  >
                    <span className={styles.name} title={session.name}>
                      {session.name}
                    </span>{' '}
                    <span className={styles.count}>
                      {countOf(
                        isCurrent ? (total ?? session.solve_count) : session.solve_count,
                        'solve',
                      )}
                    </span>
                    <span aria-hidden="true" className={styles.check}>
                      {isCurrent && <Check size={20} strokeWidth={3} />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className={styles.action} onClick={() => manage('new')}>
            <Plus aria-hidden="true" size={20} />
            New session
          </button>
          <button type="button" className={styles.action} onClick={() => manage('change')}>
            <Pencil aria-hidden="true" size={18} />
            Rename or delete
          </button>
        </div>
      )}
    </div>
  );
}
