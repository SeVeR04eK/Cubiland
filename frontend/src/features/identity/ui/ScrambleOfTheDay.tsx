import { SAMPLE_CUBE, SAMPLE_SCRAMBLE } from '@/shared/lib/sampleScramble';
import { CubeNet } from '@/shared/ui';

import styles from './ScrambleOfTheDay.module.css';

interface ScrambleOfTheDayProps {
  /** What the visitor gains by continuing with the form. */
  caption: string;
}

/** Cube net and scramble shown beside the sign-in and registration forms. */
export function ScrambleOfTheDay({ caption }: ScrambleOfTheDayProps) {
  return (
    <section aria-label="Scramble of the day" className={styles.scramble}>
      <p className={styles.overline}>Scramble of the day</p>
      <CubeNet state={SAMPLE_CUBE} />
      <p className={styles.moves}>{SAMPLE_SCRAMBLE}</p>
      <p className={styles.caption}>{caption}</p>
    </section>
  );
}
