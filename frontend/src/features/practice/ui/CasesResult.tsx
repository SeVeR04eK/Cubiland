import { ph, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { type Algorithm, CasePicture, recognitionOf } from '@/features/algorithms';
import { cx } from '@/shared/lib/cx';
import { ButtonLink } from '@/shared/ui';

import { inSeconds, practiseLabel, whatToLookAt } from '../lib/caseTexts';
import { type Drill, drillPath } from '../lib/drills';
import { caseOf } from '../lib/questions';
import type { CaseAttempt, FinishedDrill } from '../model/finishedDrill';
import styles from './CasesResult.module.css';
import type { CasesLocationState } from './NameTheCaseDrill';
import { ResultFrame } from './ResultFrame';

interface CasesResultProps {
  drill: Drill;
  finished: FinishedDrill<CaseAttempt>;
}

/** The ten cases with their times, and those that were taken for another one. */
export function CasesResult({ drill, finished }: CasesResultProps) {
  // A case that a later version does not have any more is left out.
  const answers = finished.attempts.flatMap(({ caseId, answerId, timeMs }) => {
    const [right, given] = [caseOf(caseId), caseOf(answerId)];
    return right && given ? [{ right, given, timeMs }] : [];
  });
  const mistakes = answers.filter(({ right, given }) => right !== given);
  const missed = [...new Set(mistakes.map(({ right }) => right))];
  const run = drillPath(drill.slug, 'run');
  const again: CasesLocationState = { cases: missed.map(({ id }) => id) };

  return (
    <ResultFrame
      drill={drill}
      finished={finished}
      advice={`${t`${ph({ seconds: inSeconds(finished.result.average_ms ?? 0) })} seconds per case.`} ${whatToLookAt(missed)}`}
      actions={
        <>
          {missed.length > 0 && (
            <ButtonLink to={run} replace state={again}>
              {practiseLabel(missed)}
            </ButtonLink>
          )}
          <ButtonLink to={run} replace kind={missed.length > 0 ? 'secondary' : 'primary'}>
            <Trans>Ten new questions</Trans>
          </ButtonLink>
          {missed.length === 0 && (
            <ButtonLink to={drillPath(drill.slug)} replace kind="secondary">
              <Trans>All drills</Trans>
            </ButtonLink>
          )}
        </>
      }
    >
      <ol aria-label={t`The questions`} className={styles.answers}>
        {answers.map(({ right, given, timeMs }, index) => (
          <li key={index}>
            <CasePicture algorithm={right} />
            <p className={cx(styles.name, right !== given && styles.missed)}>
              {right === given ? right.name : t`${right.name}, not ${given.name}`}
            </p>
            <p className={styles.time}>
              <Trans>{inSeconds(timeMs)} s</Trans>
            </p>
          </li>
        ))}
      </ol>
      {mistakes.length > 0 && <Comparisons pairs={pairsOf(mistakes)} />}
    </ResultFrame>
  );
}

type Pair = readonly [Algorithm, Algorithm];

/** Each two cases that were mixed up, once and whichever way round. */
function pairsOf(mistakes: readonly { right: Algorithm; given: Algorithm }[]): Pair[] {
  const pairs = new Map<string, Pair>();
  for (const { right, given } of mistakes) {
    const key = [right.id, given.id].sort().join();
    if (!pairs.has(key)) pairs.set(key, [right, given]);
  }
  return [...pairs.values()];
}

function Comparisons({ pairs }: { pairs: readonly Pair[] }) {
  return (
    <div className={styles.comparisons}>
      {pairs.map((pair) => {
        const [right, given] = pair;
        return (
          <section key={right.id + given.id}>
            <h2 className={styles.question}>
              <Trans>
                {right.name} or {given.name}?
              </Trans>
            </h2>
            <ul className={styles.pair}>
              {pair.map((item) => (
                <li key={item.id} className={styles.case}>
                  <div className={styles.picture}>
                    <CasePicture algorithm={item} />
                  </div>
                  <div>
                    <h3 className={styles.caseName}>{item.name}</h3>
                    <p lang="en">{recognitionOf(item)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
