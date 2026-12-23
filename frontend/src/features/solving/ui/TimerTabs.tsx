import { NavLink } from 'react-router';

import styles from './TimerTabs.module.css';

/** Leads from the timer to the solve history and back. */
export function TimerTabs() {
  return (
    <nav aria-label="Timer and history" className={styles.tabs}>
      <NavLink to="/timer" end className={styles.tab}>
        Timer
      </NavLink>
      <NavLink to="/timer/history" className={styles.tab}>
        History
      </NavLink>
    </nav>
  );
}
