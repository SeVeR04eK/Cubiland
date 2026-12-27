import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type ReactNode, useEffect, useRef } from 'react';
import { Link, Navigate, useParams } from 'react-router';

import { cubeOf } from '@/features/algorithms';
import { useTimeDecimals } from '@/features/settings';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { ButtonLink, Cube, type CubePose, Skeleton } from '@/shared/ui';

import type { DrillName } from '../api/types';
import { CASE_EXAMPLES, type Drill, drillOf, drillPath, DRILLS } from '../lib/drills';
import { useChosenGroups } from '../model/chosenGroups';
import { useLastResults } from '../model/useLastResults';
import { usePractisedCase } from '../model/usePractisedCase';
import { useSlowestCases } from '../model/useSlowestCases';
import { AlgorithmChoice } from './AlgorithmChoice';
import { CaseChoice } from './CaseChoice';
import styles from './PracticePage.module.css';
import { SlowestChoice } from './SlowestChoice';

/** The drills, with one of them open to be started. Open to everyone, as the timer is. */
export function PracticePage() {
  usePageTitle(t`Practice`);
  const { drill: slug } = useParams();
  const isPhone = usePhoneLayout();
  const lastResult = useLastResults();
  const decimals = useTimeDecimals();
  const chosen = slug === undefined ? DRILLS[0] : drillOf(slug);
  if (!chosen) return <Navigate to="/practice" replace />;

  const lastCaseId = lastResult('ONE_ALGORITHM')?.case_id;

  /** Null for a drill that was not done yet, and undefined while that is not known. */
  function lastTime(drill: Drill) {
    const last = lastResult(drill.name);
    return last && t`Last time: ${drill.outcome(last, decimals)}`;
  }

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <h1 className={styles.title}>
          <Trans>Practice</Trans>
        </h1>
        <DrillList chosen={chosen} lastTime={lastTime}>
          {isPhone && (
            <ChosenCard
              drill={chosen}
              lastTime={lastTime(chosen)}
              lastCaseId={lastCaseId}
              isAnswer={slug !== undefined}
            />
          )}
        </DrillList>
      </div>
      {!isPhone && (
        <section data-ground="sheet" aria-labelledby="chosen-drill" className={styles.sheet}>
          <DrillSetup drill={chosen} lastCaseId={lastCaseId} />
        </section>
      )}
    </main>
  );
}

interface DrillListProps {
  chosen: Drill;
  lastTime: (drill: Drill) => string | null | undefined;
  /** On a phone, the card of the chosen drill takes its place in the list. */
  children: ReactNode;
}

function DrillList({ chosen, lastTime, children: card }: DrillListProps) {
  return (
    <ul className={styles.drills}>
      {DRILLS.map((drill) => {
        const isChosen = drill === chosen;
        if (isChosen && card) return <li key={drill.slug}>{card}</li>;
        const last = lastTime(drill);
        return (
          <li key={drill.slug} className={styles.drill}>
            <h2 className={styles.name}>
              <Link
                to={drillPath(drill.slug)}
                replace
                preventScrollReset
                aria-current={isChosen || undefined}
                className={styles.link}
              >
                {drill.title}
              </Link>
            </h2>
            <p className={styles.text}>{card ? drill.shortText : drill.text}</p>
            <p className={styles.last}>
              {last === undefined ? (
                <Skeleton className={styles.lastLoading} />
              ) : (
                (last ?? drill.untried)
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

interface ChosenCardProps {
  drill: Drill;
  lastTime: string | null | undefined;
  lastCaseId: string | null | undefined;
  /** Whether the user asked for this drill, and it is not just the first one. */
  isAnswer: boolean;
}

function ChosenCard({ drill, lastTime, lastCaseId, isAnswer }: ChosenCardProps) {
  const card = useRef<HTMLElement>(null);

  // The link that was tapped has become this card, which may reach out of the screen.
  useEffect(() => {
    if (!isAnswer) return;
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView?.({ block: 'nearest' });
  }, [isAnswer]);

  return (
    <section
      ref={card}
      tabIndex={-1}
      data-ground="sheet"
      aria-labelledby="chosen-drill"
      className={styles.card}
    >
      <DrillSetup drill={drill} lastTime={lastTime} lastCaseId={lastCaseId} isPhone />
    </section>
  );
}

interface DrillSetupProps {
  drill: Drill;
  /** Left out where the list beside it says so. */
  lastTime?: string | null;
  /** The case of the last "One algorithm". */
  lastCaseId: string | null | undefined;
  isPhone?: boolean;
}

/** What will happen in a drill, and the way in. */
function DrillSetup({ drill, lastTime, lastCaseId, isPhone = false }: DrillSetupProps) {
  const algorithm = usePractisedCase(lastCaseId);
  const { set } = useChosenGroups();
  const slowest = useSlowestCases({ enabled: drill.name === 'SLOWEST_CASES' }).cases?.[0];
  const cubes: Partial<Record<DrillName, CubePose>> = {
    NAME_THE_CASE: { state: CASE_EXAMPLES[set] },
    ONE_ALGORITHM: { state: cubeOf(algorithm) },
    SLOWEST_CASES: slowest && { state: cubeOf(slowest.algorithm) },
  };
  return (
    <>
      <h2 id="chosen-drill" className={styles.heading}>
        {drill.title}
      </h2>
      <p className={styles.details}>{isPhone ? drill.shortText : drill.details}</p>
      <Cube
        {...(cubes[drill.name] ?? drill.cube)}
        ground="sheet"
        shadow={!isPhone}
        className={styles.cube}
      />
      {lastTime && <p className={styles.cardLast}>{lastTime}</p>}
      {drill.name === 'NAME_THE_CASE' ? (
        <CaseChoice drill={drill} isPhone={isPhone} />
      ) : drill.name === 'ONE_ALGORITHM' ? (
        <AlgorithmChoice drill={drill} algorithm={algorithm} isPhone={isPhone} />
      ) : drill.name === 'SLOWEST_CASES' ? (
        <SlowestChoice drill={drill} isPhone={isPhone} />
      ) : (
        <ButtonLink to={drillPath(drill.slug, 'run')} fullWidth={isPhone}>
          {drill.start}
        </ButtonLink>
      )}
    </>
  );
}
