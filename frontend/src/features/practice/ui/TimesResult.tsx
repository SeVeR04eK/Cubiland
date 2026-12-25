import { ALGORITHMS, CasePicture } from '@/features/algorithms';
import { useTimeDecimals } from '@/features/settings';
import { formatTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { ButtonLink } from '@/shared/ui';

import type { Drill } from '../lib/drills';
import { drillPath } from '../lib/drills';
import { whatTheTimesSay } from '../lib/timesTexts';
import type { FinishedDrill, TimedAttempt } from '../model/finishedDrill';
import { algorithmPath } from '../model/usePractisedCase';
import { Moves } from './Moves';
import { ResultFrame } from './ResultFrame';
import styles from './TimesResult.module.css';

interface TimesResultProps {
  drill: Drill;
  finished: FinishedDrill<TimedAttempt>;
}

/** The ten times of one algorithm, and its moves to look at again. */
export function TimesResult({ drill, finished }: TimesResultProps) {
  const decimals = useTimeDecimals();
  const times = finished.attempts.map(({ timeMs }) => timeMs);
  const best = times.indexOf(Math.min(...times));
  const algorithm = ALGORITHMS.find(({ id }) => id === finished.result.case_id);

  return (
    <ResultFrame
      drill={drill}
      finished={finished}
      advice={whatTheTimesSay(times, decimals)}
      actions={
        <>
          <ButtonLink
            to={
              algorithm ? algorithmPath(drill.slug, algorithm, 'run') : drillPath(drill.slug, 'run')
            }
            replace
          >
            Ten more times
          </ButtonLink>
          <ButtonLink to={drillPath(drill.slug)} replace kind="secondary">
            Another case
          </ButtonLink>
        </>
      }
    >
      <ol aria-label="The times" className={styles.times}>
        {times.map((time, index) => (
          <li key={index} className={cx(index === best && styles.best)}>
            <span className={styles.time}>{formatTime(time, decimals)}</span>
            {index === best && <span className={styles.label}>Best</span>}
          </li>
        ))}
      </ol>
      {algorithm && (
        <section className={styles.algorithm}>
          <div className={styles.picture}>
            <CasePicture algorithm={algorithm} />
          </div>
          <div>
            <h2 className={styles.name}>{algorithm.name}</h2>
            <Moves algorithm={algorithm} />
          </div>
        </section>
      )}
    </ResultFrame>
  );
}
