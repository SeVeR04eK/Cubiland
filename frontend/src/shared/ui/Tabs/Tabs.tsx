import { useLayoutEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';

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
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  const labels = tabs.map((tab) => tab.label).join();

  // On a phone the current one can be outside the row, for example after a link
  // or when it gets a longer label.
  useLayoutEffect(() => {
    const nav = navRef.current!;
    function showCurrent() {
      const current = nav.querySelector('[aria-current]')?.getBoundingClientRect();
      if (!current) return;
      const row = nav.getBoundingClientRect();
      if (current.left < row.left) nav.scrollLeft -= row.left - current.left;
      else if (current.right > row.right) nav.scrollLeft += current.right - row.right;
    }
    showCurrent();
    // The row gets shorter when a phone is turned.
    const observer = window.ResizeObserver ? new ResizeObserver(showCurrent) : undefined;
    observer?.observe(nav);
    return () => observer?.disconnect();
  }, [pathname, labels]);

  return (
    <nav ref={navRef} aria-label={label} className={cx(styles.tabs, className)}>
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
