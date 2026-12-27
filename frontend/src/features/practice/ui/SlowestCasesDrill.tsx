import { t } from '@lingui/core/macro';
import { useState } from 'react';
import { Navigate } from 'react-router';

import { useOwnAlgorithms } from '@/features/algorithms';
import { useTimeDecimals } from '@/features/settings';

import { type Drill, drillPath } from '../lib/drills';
import { drawCases, REPETITIONS } from '../lib/questions';
import { inWords } from '../lib/timesTexts';
import { type SlowCaseAttempt, useFinishDrill } from '../model/finishedDrill';
import { MIN_SLOW_CASES, type SlowCase, useSlowestCases } from '../model/useSlowestCases';
import { DrillFrame } from './DrillFrame';
import { TimedMoves } from './TimedMoves';

/** The slowest cases in turn, ten times against the clock. */
export function SlowestCasesDrill({ drill }: { drill: Drill }) {
  const { signedIn, cases, isFetching, hasFailed } = useSlowestCases();
  const [chosen, setChosen] = useState<SlowCase[]>();

  // They stay as they are at the start, also when they are loaded again meanwhile.
  if (!chosen && cases && cases.length >= MIN_SLOW_CASES && !isFetching) setChosen(cases);
  if (chosen) return <Repetitions drill={drill} cases={chosen} />;
  if (signedIn && !hasFailed && (!cases || isFetching))
    return <DrillFrame drill={drill} children={null} />;
  // The page of the drill says what is missing.
  return <Navigate to={drillPath(drill.slug)} replace />;
}

function Repetitions({ drill, cases }: { drill: Drill; cases: readonly SlowCase[] }) {
  const decimals = useTimeDecimals();
  const finish = useFinishDrill(drill);
  const [drawn] = useState(() =>
    drawCases(
      cases.map(({ algorithm }) => algorithm),
      REPETITIONS,
    ),
  );
  const own = useOwnAlgorithms();
  const slowCase = (caseId: string) => cases.find(({ algorithm }) => algorithm.id === caseId)!;

  return (
    <TimedMoves
      drill={drill}
      cases={drawn.map(own.of)}
      reminder={t`Only the moves count, so begin with any cube. The next case comes after each time.`}
      comparison={({ caseId }) => {
        const { algorithm, usualMs } = slowCase(caseId);
        return t`${algorithm.name}, usually ${inWords(usualMs, decimals)}`;
      }}
      next={t`Next case`}
      onFinish={(attempts, averageMs) =>
        finish<SlowCaseAttempt>(
          attempts.map((attempt) => ({ ...attempt, usualMs: slowCase(attempt.caseId).usualMs })),
          averageMs,
        )
      }
    />
  );
}
