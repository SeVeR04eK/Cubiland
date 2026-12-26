import type { ReactNode } from 'react';

import { usePageTitle } from '@/shared/lib/usePageTitle';

import styles from './TextPage.module.css';

export interface TextSection {
  question: string;
  answer: ReactNode;
}

interface TextPageProps {
  title: string;
  lead: string;
  sections: TextSection[];
}

/** A page of questions and answers, such as the one about privacy. */
export function TextPage({ title, lead, sections }: TextPageProps) {
  usePageTitle(title);
  return (
    <main data-ground="sheet" className={styles.sheet}>
      <div className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{lead}</p>
      </div>
      <dl className={styles.sections}>
        {sections.map(({ question, answer }) => (
          <div key={question}>
            <dt className={styles.question}>{question}</dt>
            <dd className={styles.answer}>{answer}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
