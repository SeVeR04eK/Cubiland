import type { ReactNode } from 'react';

import styles from './AuthPage.module.css';

interface AuthPageProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

/**
 * Content column of the signed-out screens: a 608 px column 40 px below the
 * header, with the page title and subtitle aligned to the card's content.
 */
export function AuthPage({ title, subtitle, children }: AuthPageProps) {
  return (
    <main className={styles.page}>
      <div className={styles.heading}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.subtitle}>{subtitle}</p>
      </div>
      {children}
    </main>
  );
}
