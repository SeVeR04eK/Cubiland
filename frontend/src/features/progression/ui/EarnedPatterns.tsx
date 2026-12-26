import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { formatRecentDay } from '@/shared/lib/formatDate';
import { Cube } from '@/shared/ui';

import type { EarnedPattern } from '../api/achievementsApi';
import { ACHIEVEMENTS } from '../lib/achievements';
import styles from './EarnedPatterns.module.css';

/** What someone has earned, each as the pattern that their cube has learned. */
export function EarnedPatterns({ items }: { items: EarnedPattern[] }) {
  return (
    <ul className={styles.patterns}>
      {items.map(({ achievement, earned_at }) => {
        const { name, pattern } = ACHIEVEMENTS[achievement];
        return (
          <li key={achievement}>
            <Cube
              state={cubeStateFromMoves(pattern.moves)}
              ground="sheet"
              className={styles.cube}
            />
            <h3 className={styles.name}>{name}</h3>
            <time dateTime={earned_at} className={styles.day}>
              {formatRecentDay(earned_at)}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
