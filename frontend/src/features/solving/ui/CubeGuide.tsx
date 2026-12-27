import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import type { ScrambleProgress } from '../lib/scrambleProgress';
import styles from './CubeGuide.module.css';

/** What to do with the connected cube until it is scrambled. */
export function CubeGuide({ progress }: { progress: ScrambleProgress }) {
  const { isScrambled, wayBack } = progress;
  return (
    <p role="status" className={styles.guide}>
      {isScrambled ? (
        t`Your cube is scrambled.`
      ) : wayBack === null ? (
        t`Solve your cube first.`
      ) : wayBack.length > 0 ? (
        <>
          <Trans>Turn back:</Trans> <strong className={styles.moves}>{wayBack.join(' ')}</strong>
        </>
      ) : (
        t`White on top, green in front.`
      )}
    </p>
  );
}
