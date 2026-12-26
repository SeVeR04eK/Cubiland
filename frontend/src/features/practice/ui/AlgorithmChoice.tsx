import { useSearchParams } from 'react-router';

import type { Algorithm } from '@/features/algorithms';
import { countOf } from '@/shared/lib/countOf';
import { splitMoves } from '@/shared/lib/cubeState';
import { ButtonLink } from '@/shared/ui';

import type { Drill } from '../lib/drills';
import { CASES } from '../lib/questions';
import { algorithmPath } from '../model/usePractisedCase';
import { SetupChoice } from './SetupChoice';
import { SheetFilter } from './SheetFilter';

interface AlgorithmChoiceProps {
  drill: Drill;
  algorithm: Algorithm;
  isPhone: boolean;
}

/** The case that "One algorithm" repeats, and the way into the drill. */
export function AlgorithmChoice({ drill, algorithm, isPhone }: AlgorithmChoiceProps) {
  const [, setParams] = useSearchParams();
  const count = countOf(splitMoves(algorithm.moves).length, 'move');

  return (
    <SetupChoice
      title="Case"
      summary={`${algorithm.name}, ${count}`}
      choose="Choose another"
      start={
        <ButtonLink to={algorithmPath(drill.slug, algorithm, 'run')} fullWidth={isPhone}>
          {drill.start}
        </ButtonLink>
      }
      isPhone={isPhone}
    >
      {CASES.PLL.map(({ id, name }) => (
        <SheetFilter
          key={id}
          selected={id === algorithm.id}
          onSelect={() => setParams({ case: id }, { replace: true, preventScrollReset: true })}
        >
          {name}
        </SheetFilter>
      ))}
    </SetupChoice>
  );
}
