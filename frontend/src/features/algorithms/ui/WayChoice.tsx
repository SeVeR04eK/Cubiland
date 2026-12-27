import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useId } from 'react';

import { useAuthStore } from '@/features/identity';
import { cx } from '@/shared/lib/cx';
import { spacedMoves } from '@/shared/lib/cubeState';

import type { Algorithm } from '../lib/algorithms';
import type { OwnAlgorithms } from '../model/useOwnAlgorithms';
import styles from './WayChoice.module.css';

/** All algorithms for a case. The one that is chosen here is used everywhere. */
export function WayChoice({ algorithm, own }: { algorithm: Algorithm; own: OwnAlgorithms }) {
  const id = useId();
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { name, ways, moves } = algorithm;

  return (
    <fieldset aria-describedby={`${id}-note`} className={styles.choice}>
      <legend className={styles.title}>
        <Trans>Your algorithm for {name}</Trans>
      </legend>
      {ways.map((way) => {
        const isChosen = way.moves === moves && !own.isLoading;
        return (
          <label key={way.moves} className={cx(styles.way, isChosen && styles.chosen)}>
            <input
              type="radio"
              name={id}
              checked={isChosen}
              disabled={own.isLoading}
              className={styles.radio}
              onChange={() => own.choose(algorithm, way.moves)}
            />
            {spacedMoves(way.moves)}
          </label>
        );
      })}
      <p id={`${id}-note`} className={styles.note}>
        {signedIn
          ? t`The lists and the practice use the one you choose.`
          : t`The lists and the practice use the one you choose, until you load the page again. With an account, it stays.`}
      </p>
    </fieldset>
  );
}
