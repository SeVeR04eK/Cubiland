import type { ReactNode } from 'react';

import styles from './WorkspacePage.module.css';

export interface WorkspacePageProps {
  title: string;
  subtitle: ReactNode;
  children?: ReactNode;
}

/** A signed-in page: its heading, one line about it, and the content. */
export function WorkspacePage({ title, subtitle, children }: WorkspacePageProps) {
  return (
    <main className={styles.page}>
      <h1>{title}</h1>
      <p className={styles.subtitle}>{subtitle}</p>
      {children && <div className={styles.content}>{children}</div>}
    </main>
  );
}
