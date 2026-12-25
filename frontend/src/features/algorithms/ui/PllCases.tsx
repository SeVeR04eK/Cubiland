import { countOf } from '@/shared/lib/countOf';
import { spacedMoves } from '@/shared/lib/cubeState';

import { type Algorithm, groupsOf } from '../lib/algorithms';
import { CasePicture } from './CasePicture';
import styles from './PllCases.module.css';

/** The cases of PLL with their moves, by what the moves change. */
export function PllCases({ algorithms }: { algorithms: readonly Algorithm[] }) {
  return (
    <div data-ground="sheet" className={styles.sheet}>
      {groupsOf(algorithms).map((group) => (
        <section key={group.name}>
          <div className={styles.head}>
            <h2 className={styles.heading}>{group.name}</h2>
            <p className={styles.count}>{countOf(group.algorithms.length, 'case')}</p>
          </div>
          <ul className={styles.cases}>
            {group.algorithms.map((algorithm) => (
              <li key={algorithm.id} className={styles.case}>
                <div className={styles.picture}>
                  <CasePicture algorithm={algorithm} />
                </div>
                <div className={styles.about}>
                  <h3 className={styles.name}>{algorithm.name}</h3>
                  <p className={styles.moves}>{spacedMoves(algorithm.moves)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
