import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './AuthPage.module.css';

interface AuthPageProps {
  title: string;
  subtitle?: string;
  /** Shown to the left of the column on desktop only. */
  aside?: ReactNode;
  /** Set --auth-page-offset here to place the column at the design's height. */
  className?: string;
  children: ReactNode;
}

/** Content of the signed-out screens: a 440 px column with the page heading and a card. */
export function AuthPage({ title, subtitle, aside, className, children }: AuthPageProps) {
  return (
    <main className={cx(styles.page, className)}>
      {aside && <div className={styles.aside}>{aside}</div>}
      <div className={styles.column}>
        <div className={styles.heading}>
          <h1>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}
