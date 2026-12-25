import { useState } from 'react';

import { spacedMoves } from '@/shared/lib/cubeState';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';

import { ALGORITHMS } from '../lib/lastLayer';
import styles from './Algorithms.module.css';
import { CasePicture } from './CasePicture';

/** Every case of the last layer. On a large screen the one pointed at tells its moves. */
export function Algorithms() {
  const isPhone = usePhoneLayout();
  const [chosen, setChosen] = useState(ALGORITHMS.find(({ name }) => name === 'T')!);

  return (
    <section data-ground="mat" className={styles.algorithms}>
      <div className={styles.head}>
        <div>
          <h2 className={styles.title}>All {ALGORITHMS.length} algorithms for the last layer</h2>
          <p className={styles.lead}>
            57 cases turn the last face to one colour, and 21 put its pieces in place.
          </p>
        </div>
        {!isPhone && (
          <p aria-live="polite" className={styles.chosen}>
            <strong>{chosen.name}</strong>
            {spacedMoves(chosen.moves)}
          </p>
        )}
      </div>
      {isPhone ? (
        <div
          role="img"
          aria-label={`Pictures of the ${ALGORITHMS.length} cases`}
          className={styles.cases}
        >
          {ALGORITHMS.map((algorithm) => (
            <CasePicture key={algorithm.name} algorithm={algorithm} />
          ))}
        </div>
      ) : (
        <div role="radiogroup" aria-label="Case" className={styles.cases}>
          {ALGORITHMS.map((algorithm) => (
            <label
              key={algorithm.name}
              title={algorithm.name}
              className={styles.case}
              onPointerEnter={() => setChosen(algorithm)}
            >
              <input
                type="radio"
                name="case"
                checked={algorithm === chosen}
                className="visually-hidden"
                onChange={() => setChosen(algorithm)}
              />
              <span className="visually-hidden">{algorithm.name}</span>
              <CasePicture algorithm={algorithm} />
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
