import { t } from '@lingui/core/macro';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import { formatMeasured, formatTime } from '@/features/solving';
import { countOf } from '@/shared/lib/countOf';
import { spacedMoves } from '@/shared/lib/cubeState';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';

import type { Mark } from '../api/types';
import { type Algorithm, groupsOf } from '../lib/algorithms';
import { labelOf, stateOf } from '../lib/marks';
import { casePath } from '../lib/paths';
import { useBestTimes } from '../model/useBestTimes';
import { useOwnAlgorithms } from '../model/useOwnAlgorithms';
import type { CaseMarks } from '../model/useMarks';
import { CasePicture } from './CasePicture';
import { MarkSign } from './MarkSign';
import styles from './PllCases.module.css';

export interface CasesProps {
  algorithms: readonly Algorithm[];
  /** What the list shows, for the way back from a case. */
  shown: URLSearchParams;
  /** Undefined for visitors. */
  marks: CaseMarks | undefined;
  /** Stands above the cases. */
  filter?: ReactNode;
}

/** The cases of PLL with their moves, by what the moves change. */
export function PllCases({ algorithms, shown, marks, filter }: CasesProps) {
  const bestOf = useBestTimes();
  const own = useOwnAlgorithms();

  return (
    <div data-ground="sheet" className={styles.sheet}>
      {filter}
      {groupsOf(algorithms).map((group) => (
        <section key={group.name}>
          <div className={styles.head}>
            <h2 lang="en" className={styles.heading}>
              {group.name}
            </h2>
            <p className={styles.count}>{countOf(group.algorithms.length, 'case')}</p>
          </div>
          <ul className={styles.cases}>
            {group.algorithms.map((algorithm) => (
              <li key={algorithm.id} className={styles.case}>
                <div className={styles.picture}>
                  <CasePicture algorithm={algorithm} />
                </div>
                <div className={styles.about}>
                  <div className={styles.title}>
                    <h3 className={styles.name}>
                      <Link to={casePath(algorithm, shown)} className={styles.link}>
                        {algorithm.name}
                      </Link>
                    </h3>
                    <CaseMark mark={marks?.of(algorithm.id)} />
                  </div>
                  <p className={styles.moves}>{spacedMoves(own.of(algorithm).moves)}</p>
                  <BestTime ms={bestOf(algorithm.id)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CaseMark({ mark }: { mark: Mark | undefined }) {
  if (!mark) return null;
  return (
    <p className={styles.mark}>
      <MarkSign mark={mark} />
      {labelOf(stateOf(mark))}
    </p>
  );
}

function BestTime({ ms }: { ms: number | undefined }) {
  const isPhone = usePhoneLayout();
  const decimals = useTimeDecimals();
  if (ms === undefined) return null;

  return (
    <p className={styles.best}>
      {isPhone
        ? t`best ${formatTime(ms, decimals)}`
        : t`Your best: ${formatMeasured({ duration_ms: ms }, decimals)}`}
    </p>
  );
}
