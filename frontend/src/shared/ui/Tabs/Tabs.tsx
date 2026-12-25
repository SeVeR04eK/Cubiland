import { NavLink } from 'react-router';

import { cx } from '@/shared/lib/cx';

import styles from './Tabs.module.css';

export interface TabsProps {
  /** Names the group of pages for assistive technology. */
  label: string;
  tabs: readonly { to: string; label: string; end?: boolean; count?: number }[];
  className?: string;
}

/** Links between the pages of one area; a blue line marks the current one. */
export function Tabs({ label, tabs, className }: TabsProps) {
  return (
    <nav aria-label={label} className={cx(styles.tabs, className)}>
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.end} className={styles.tab}>
          {tab.label}
          {tab.count !== undefined && (
            <>
              {' '}
              <span className={styles.count}>{tab.count}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
