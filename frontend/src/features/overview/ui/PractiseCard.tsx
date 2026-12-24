import { SAMPLE_CUBE } from '@/shared/lib/sampleScramble';
import { ButtonLink, CubeNet } from '@/shared/ui';

import styles from './Overview.module.css';

/** The way to the timer. */
export function PractiseCard({ children }: { children: string }) {
  return (
    <section aria-labelledby="practise" className={styles.card}>
      <div className={styles.practise}>
        <h2 id="practise">Ready to practise?</h2>
        <p>{children}</p>
      </div>
      <CubeNet state={SAMPLE_CUBE} className={styles.net} />
      <div className={styles.actions}>
        <ButtonLink to="/timer" kind="secondary">
          Open timer
        </ButtonLink>
      </div>
    </section>
  );
}
