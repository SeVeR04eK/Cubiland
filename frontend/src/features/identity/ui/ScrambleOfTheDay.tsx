import { CubeNet, type CubeState } from '@/shared/ui';

import styles from './ScrambleOfTheDay.module.css';

// The design's scramble and the cube it leads to, from a solved cube with
// white on top and green in front. Change them together.
const SCRAMBLE = "L2 D' F' U L2 B' D R' U2 R2 F R2 B L2 B R2 B' D2 L2 F2";
const SCRAMBLED_CUBE: CubeState = {
  U: 'BWYYWRBBB',
  L: 'RGRWOWBBO',
  F: 'YWOOGGWGY',
  R: 'WYRRRYOYW',
  B: 'GGWBBRROY',
  D: 'GOGRYOOBG',
};

interface ScrambleOfTheDayProps {
  /** What the visitor gains by continuing with the form. */
  caption: string;
}

/** Cube net and scramble shown beside the sign-in and registration forms. */
export function ScrambleOfTheDay({ caption }: ScrambleOfTheDayProps) {
  return (
    <section aria-label="Scramble of the day" className={styles.scramble}>
      <p className={styles.overline}>Scramble of the day</p>
      <CubeNet state={SCRAMBLED_CUBE} />
      <p className={styles.moves}>{SCRAMBLE}</p>
      <p className={styles.caption}>{caption}</p>
    </section>
  );
}
