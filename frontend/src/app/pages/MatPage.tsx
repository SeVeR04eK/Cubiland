import type { ReactNode } from 'react';

import styles from './MatPage.module.css';

interface MatPageProps {
  title: string;
  text: string;
  actions: ReactNode;
  /** The cube beside the text. */
  picture: ReactNode;
}

/** A page on the mat that says what has happened and where to go on. */
export function MatPage({ title, text, actions, picture }: MatPageProps) {
  return (
    <main data-ground="mat" className={styles.page}>
      <div className={styles.text}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{text}</p>
        <div className={styles.actions}>{actions}</div>
      </div>
      <div className={styles.picture}>{picture}</div>
    </main>
  );
}
