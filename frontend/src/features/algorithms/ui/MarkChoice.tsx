import { t } from '@lingui/core/macro';

import { Choice } from '@/shared/ui';

import type { Algorithm } from '../lib/algorithms';
import { titleOf } from '../lib/describe';
import { MARK_STATES, stateOf } from '../lib/marks';
import type { CaseMarks } from '../model/useMarks';

const OPTIONS = MARK_STATES.map(({ name, label }) => ({ value: name, label }));

interface MarkChoiceProps {
  algorithm: Algorithm;
  marks: CaseMarks;
  className?: string;
}

/** Whether the user has learned a case. */
export function MarkChoice({ algorithm, marks, className }: MarkChoiceProps) {
  return (
    <Choice
      label={t`How well you know ${titleOf(algorithm)}`}
      options={OPTIONS}
      value={stateOf(marks.of(algorithm.id))}
      onChange={(chosen) =>
        marks.set(algorithm, MARK_STATES.find(({ name }) => name === chosen)!.mark)
      }
      className={className}
    />
  );
}
