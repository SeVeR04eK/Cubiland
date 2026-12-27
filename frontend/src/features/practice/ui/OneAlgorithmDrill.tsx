import { t } from '@lingui/core/macro';

import type { Drill } from '../lib/drills';
import { REPETITIONS } from '../lib/questions';
import { useFinishDrill } from '../model/finishedDrill';
import { usePractisedCase } from '../model/usePractisedCase';
import { TimedMoves } from './TimedMoves';

/** The same moves ten times, each time against the clock. */
export function OneAlgorithmDrill({ drill }: { drill: Drill }) {
  const algorithm = usePractisedCase();
  const finish = useFinishDrill(drill);
  return (
    <TimedMoves
      drill={drill}
      cases={Array.from({ length: REPETITIONS }, () => algorithm)}
      reminder={t`Start with a solved cube and go on from there. You never have to set it up again.`}
      next={t`Once more`}
      onFinish={(attempts, averageMs) => finish(attempts, averageMs, algorithm.id)}
    />
  );
}
