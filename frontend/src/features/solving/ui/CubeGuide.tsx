import type { ScrambleProgress } from '../lib/scrambleProgress';
import styles from './CubeGuide.module.css';

/** What to do with the connected cube until it is scrambled. */
export function CubeGuide({ progress }: { progress: ScrambleProgress }) {
  const { isScrambled, wayBack } = progress;
  return (
    <p role="status" className={styles.guide}>
      {isScrambled ? (
        'Your cube is scrambled.'
      ) : wayBack === null ? (
        'Solve your cube first.'
      ) : wayBack.length > 0 ? (
        <>
          Turn back: <strong className={styles.moves}>{wayBack.join(' ')}</strong>
        </>
      ) : (
        'White on top, green in front.'
      )}
    </p>
  );
}
