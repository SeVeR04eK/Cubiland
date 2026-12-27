import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useState } from 'react';

import { CasePicture, LAST_LAYER } from '@/features/algorithms';
import { spacedMoves } from '@/shared/lib/cubeState';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';

import styles from './Algorithms.module.css';

/** Every case of the last layer. On a large screen the one pointed at tells its moves. */
export function Algorithms() {
  const isPhone = usePhoneLayout();
  const [chosen, setChosen] = useState(LAST_LAYER.find(({ name }) => name === 'T')!);

  return (
    <section data-ground="mat" className={styles.algorithms}>
      <div className={styles.head}>
        <div>
          <h2 className={styles.title}>
            <Trans>All {LAST_LAYER.length} algorithms for the last layer</Trans>
          </h2>
          <p className={styles.lead}>
            <Trans>Find a case by its picture, then drill it until you know its name.</Trans>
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
          aria-label={t`Pictures of the ${LAST_LAYER.length} cases`}
          className={styles.cases}
        >
          {LAST_LAYER.map((algorithm) => (
            <CasePicture key={algorithm.name} algorithm={algorithm} />
          ))}
        </div>
      ) : (
        <div role="radiogroup" aria-label={t`Case`} className={styles.cases}>
          {LAST_LAYER.map((algorithm) => (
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
