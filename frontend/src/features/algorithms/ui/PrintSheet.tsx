import { plural } from '@lingui/core/macro';
import { createPortal } from 'react-dom';

import { splitMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';

import { type Algorithm, groupsOf } from '../lib/algorithms';
import { useOwnAlgorithms } from '../model/useOwnAlgorithms';
import { CasePicture } from './CasePicture';
import styles from './PrintSheet.module.css';

interface PrintSheetProps {
  title: string;
  algorithms: readonly Algorithm[];
}

/** The cases of a list on paper. It takes the place of the whole app while it is printed. */
export function PrintSheet({ title, algorithms }: PrintSheetProps) {
  const own = useOwnAlgorithms();

  return createPortal(
    <div data-ground="sheet" className={styles.sheet}>
      <header className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
        <p>
          {plural(algorithms.length, {
            one: '# case from Cubiland',
            other: '# cases from Cubiland',
          })}
        </p>
      </header>
      {groupsOf(algorithms).map((group) => (
        <section key={group.name}>
          <h2 className={styles.group}>{group.name}</h2>
          <ul className={styles.cases}>
            {group.algorithms.map(own.of).map((algorithm) => (
              <li key={algorithm.id} className={styles.case}>
                <div className={cx(styles.picture, algorithm.set === 'F2L' && styles.cube)}>
                  <CasePicture algorithm={algorithm} />
                </div>
                <div>
                  <h3 className={styles.name}>
                    {algorithm.name}
                    {algorithm.nickname && (
                      <span className={styles.nickname}> {algorithm.nickname}</span>
                    )}
                  </h3>
                  <p className={styles.parts}>
                    {algorithm.parts.map((part, index) => (
                      <span key={index} className={styles.part}>
                        {splitMoves(part).join(' ')}
                      </span>
                    ))}
                    {algorithm.lastTurn && (
                      <span className={styles.part}>({algorithm.lastTurn})</span>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>,
    document.body,
  );
}
