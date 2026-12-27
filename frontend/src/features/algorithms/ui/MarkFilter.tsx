import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { Filter } from '@/shared/ui';

import type { Algorithm } from '../lib/algorithms';
import { MARK_STATES, type MarkState, stateOf } from '../lib/marks';
import type { CaseMarks } from '../model/useMarks';
import styles from './MarkFilter.module.css';
import { MarkSign } from './MarkSign';

interface MarkFilterProps {
  algorithms: readonly Algorithm[];
  marks: CaseMarks;
  chosen: MarkState | undefined;
  onChoose: (state: MarkState | undefined) => void;
}

/** Narrows a list to the cases that are learned, or that are not. It explains the signs too. */
export function MarkFilter({ algorithms, marks, chosen, onChoose }: MarkFilterProps) {
  const states = algorithms.map(({ id }) => stateOf(marks.of(id)));

  return (
    <div role="group" aria-label={t`Show`} className={styles.filter}>
      <Filter selected={!chosen} onSelect={() => onChoose(undefined)}>
        <span className={styles.label}>
          <Trans>All</Trans> <span className={styles.count}>{algorithms.length}</span>
        </span>
      </Filter>
      {MARK_STATES.toReversed().map(({ name, label, mark }) => (
        <Filter key={name} selected={name === chosen} onSelect={() => onChoose(name)}>
          <span className={styles.label}>
            {mark && <MarkSign mark={mark} />}
            {label}{' '}
            <span className={styles.count}>{states.filter((state) => state === name).length}</span>
          </span>
        </Filter>
      ))}
    </div>
  );
}
