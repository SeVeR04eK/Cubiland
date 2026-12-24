import { SOLVED_CUBE } from '@/shared/lib/cubeState';
import { Cube } from '@/shared/ui';

import styles from './MatPage.module.css';

/** A cube that is stuck between two turns, for a page that did not load. */
export function StuckCube() {
  return <Cube state={SOLVED_CUBE} move="U" progress={0.5} shadow className={styles.stuck} />;
}
