import { ChartNoAxesColumnIncreasing, GraduationCap, House, Settings, Timer } from 'lucide-react';
import { NavLink } from 'react-router';

import { cx } from '@/shared/lib/cx';

import { AccountMenu } from './AccountMenu';
import styles from './Sidebar.module.css';

interface SidebarProps {
  id: string;
  className?: string;
  /** Called when a destination is chosen. */
  onNavigate: () => void;
}

/**
 * Workspace navigation with the account card at the bottom. It lists the
 * destinations that exist; the design's others join as their screens do.
 */
export function Sidebar({ id, className, onNavigate }: SidebarProps) {
  return (
    <div id={id} className={cx(styles.sidebar, className)}>
      <nav aria-label="Workspace">
        <p aria-hidden="true" className={styles.overline}>
          Workspace
        </p>
        <NavLink to="/" end className={styles.item} onClick={onNavigate}>
          <House aria-hidden="true" size={20} className={styles.icon} />
          Overview
        </NavLink>
        <NavLink to="/courses" className={cx(styles.item, styles.learning)} onClick={onNavigate}>
          <GraduationCap aria-hidden="true" size={20} className={styles.icon} />
          Learning
        </NavLink>
        <NavLink to="/timer" className={cx(styles.item, styles.timer)} onClick={onNavigate}>
          <Timer aria-hidden="true" size={20} className={styles.icon} />
          Timer
        </NavLink>
        <NavLink
          to="/statistics"
          className={cx(styles.item, styles.statistics)}
          onClick={onNavigate}
        >
          <ChartNoAxesColumnIncreasing aria-hidden="true" size={20} className={styles.icon} />
          Statistics
        </NavLink>
        <NavLink to="/settings" className={styles.item} onClick={onNavigate}>
          <Settings aria-hidden="true" size={20} className={styles.icon} />
          Settings
        </NavLink>
      </nav>
      <AccountMenu onNavigate={onNavigate} />
    </div>
  );
}
