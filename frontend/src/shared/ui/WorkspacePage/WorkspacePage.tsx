import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './WorkspacePage.module.css';

export interface WorkspacePageProps {
  title: string;
  subtitle: ReactNode;
  className?: string;
  children?: ReactNode;
}

/** A signed-in page: its heading, one line about it, and the content. */
export function WorkspacePage({ title, subtitle, className, children }: WorkspacePageProps) {
  return (
    <main className={cx(styles.page, className)}>
      <h1>{title}</h1>
      <p className={styles.subtitle}>{subtitle}</p>
      {children && <div className={styles.content}>{children}</div>}
    </main>
  );
}
