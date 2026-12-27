import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { CasePicture } from '@/features/algorithms';
import { useTimeDecimals } from '@/features/settings';
import { formatTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { ButtonLink } from '@/shared/ui';

import { type Drill, drillPath } from '../lib/drills';
import { caseOf } from '../lib/questions';
import { inWords, mean, whatTheCasesSay } from '../lib/timesTexts';
import type { FinishedDrill, SlowCaseAttempt } from '../model/finishedDrill';
import { algorithmPath } from '../model/usePractisedCase';
import { ResultFrame } from './ResultFrame';
import styles from './SlowestResult.module.css';

interface SlowestResultProps {
  drill: Drill;
  finished: FinishedDrill<SlowCaseAttempt>;
}

/** The slow cases with their times of the drill beside those from before. */
export function SlowestResult({ drill, finished }: SlowestResultProps) {
  const decimals = useTimeDecimals();
  const { attempts } = finished;
  const cases = [...new Set(attempts.map(({ caseId }) => caseId))]
    .flatMap((id) => {
      const own = attempts.filter(({ caseId }) => caseId === id);
      const algorithm = caseOf(id);
      if (!algorithm) return [];
      const nowMs = mean(own.map(({ timeMs }) => timeMs));
      return [{ algorithm, name: algorithm.name, nowMs, usualMs: own[0]!.usualMs }];
    })
    .sort((one, other) => other.nowMs - one.nowMs);
  const slowest = cases[0]!;

  return (
    <ResultFrame
      drill={drill}
      finished={finished}
      advice={whatTheCasesSay(cases, decimals)}
      actions={
        <>
          <ButtonLink to={drillPath(drill.slug, 'run')} replace>
            <Trans>Ten more times</Trans>
          </ButtonLink>
          <ButtonLink
            to={algorithmPath('one-algorithm', slowest.algorithm, 'run')}
            replace
            kind="secondary"
          >
            <Trans>Repeat only {slowest.name}</Trans>
          </ButtonLink>
        </>
      }
    >
      <ol aria-label={t`The cases`} className={styles.cases}>
        {cases.map(({ algorithm, name, nowMs, usualMs }) => (
          <li key={algorithm.id} className={styles.case}>
            <div className={styles.picture}>
              <CasePicture algorithm={algorithm} />
            </div>
            <p className={styles.name}>{name}</p>
            <p className={cx(styles.now, nowMs < usualMs && styles.faster)}>
              {formatTime(nowMs, decimals)}
            </p>
            <p className={styles.usual}>
              <Trans>before {inWords(usualMs, decimals)}</Trans>
            </p>
          </li>
        ))}
      </ol>
    </ResultFrame>
  );
}
