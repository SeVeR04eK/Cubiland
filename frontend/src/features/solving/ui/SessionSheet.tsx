import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type ReactNode, useMemo } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Skeleton } from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import {
  type Average,
  calculateMetric,
  formatAverage,
  type Metric,
  METRICS,
  resultOf,
  type SessionMetric,
} from '../lib/averages';
import { formatResult } from '../lib/formatTime';
import { useUnsavedSolves } from '../model/unsavedSolves';
import { PersonalBestBadge } from './PersonalBestBadge';
import styles from './SessionSheet.module.css';
import { SolveLink } from './SolveLink';

export interface SessionSheetProps {
  /** The name of the session, or the button that opens the others. */
  name: ReactNode;
  /** Newest first; of a long session only the last ones. */
  solves: readonly TimedSolve[];
  /** How many there are. Unknown while they load. */
  total: number | undefined;
  metrics: readonly SessionMetric[] | undefined;
  personalBestId?: string;
  /** The solve that has just ended. */
  lastId: string | undefined;
  /** Those that could not be saved. */
  unsavedIds?: readonly string[];
  /** Leads to every solve. */
  link?: ReactNode;
  /** Whether each solve that is saved leads to its details. */
  hasDetails?: boolean;
  /** Whether to list all of these solves instead of the last few. */
  isExpanded?: boolean;
  /** Stands in place of the solves, for example when they could not be loaded. */
  failure?: ReactNode;
  note?: ReactNode;
}

/** The averages and the last solves of a session. On a phone it has room for few. */
export function SessionSheet(props: SessionSheetProps) {
  return usePhoneLayout() ? <Summary {...props} /> : <Details {...props} />;
}

/** As many as an average of 5 is made of. The others still count towards the averages. */
export const SHOWN_SOLVES = 5;
const AO5 = METRICS.find(({ metric }) => metric === 'AO5')!;

function Details({
  name,
  solves,
  total,
  metrics,
  personalBestId,
  lastId,
  unsavedIds,
  link,
  hasDetails = false,
  isExpanded = false,
  failure,
  note,
}: SessionSheetProps) {
  const decimals = useTimeDecimals();
  const shown = isExpanded ? solves : solves.slice(0, SHOWN_SOLVES);
  const averages = useMemo(() => {
    const results = solves.map(resultOf);
    return results.map(
      (_, index) => calculateMetric(results.slice(index, index + AO5.solves), AO5).current,
    );
  }, [solves]);

  return (
    <>
      <div className={styles.head}>
        {name}
        {total === undefined ? (
          !failure && <Skeleton width={70} />
        ) : (
          <p className={styles.total}>{countOf(total, 'solve')}</p>
        )}
      </div>
      {failure ?? (
        <>
          <Averages metrics={metrics} />
          {total === undefined ? (
            <LoadingSolves />
          ) : (
            <table role="table" aria-label={t`Last solves`} className={styles.table}>
              <thead role="rowgroup">
                <tr role="row" className={cx(styles.solve, styles.titles)}>
                  <th role="columnheader">
                    <Trans>Solve</Trans>
                  </th>
                  <th role="columnheader">
                    <Trans>Time</Trans>
                  </th>
                  <th role="columnheader">Ao5</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {shown.map((solve, index) => (
                  <tr
                    role="row"
                    key={solve.id}
                    className={cx(styles.solve, solve.id === lastId && styles.last)}
                  >
                    <th role="rowheader" scope="row">
                      {total - index}
                    </th>
                    <td role="cell">
                      <span className={styles.time}>
                        <MarkedTime
                          solve={solve}
                          isUnsaved={unsavedIds?.includes(solve.id)}
                          isBest={solve.id === personalBestId}
                          hasDetails={hasDetails}
                        />
                      </span>
                    </td>
                    <td role="cell">
                      <Value value={averages[index]} decimals={decimals} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {total === 0 && (
            <p className={styles.empty}>
              <Trans>Your solves are listed here.</Trans>
            </p>
          )}
          {link && <p className={styles.all}>{link}</p>}
        </>
      )}
      {note}
    </>
  );
}

interface MarkedTimeProps {
  solve: TimedSolve;
  isUnsaved: boolean | undefined;
  isBest: boolean;
  hasDetails: boolean;
}

/** There is room for one mark; that a solve is not saved is the more important one. */
function MarkedTime({ solve, isUnsaved, isBest, hasDetails }: MarkedTimeProps) {
  // One that is still on its way to the API has no details there.
  const isKnown = useUnsavedSolves(({ solves }) => !solves.some(({ id }) => id === solve.id));
  const time = <SolveTime solve={solve} />;
  return (
    <>
      {isUnsaved ? (
        <span className={styles.unsaved}>
          <Trans>Not saved</Trans>{' '}
        </span>
      ) : (
        isBest && <PersonalBestBadge />
      )}
      {hasDetails && isKnown ? (
        <SolveLink solveId={solve.id} source={solve.session_id ?? undefined}>
          {time}
        </SolveLink>
      ) : (
        time
      )}
    </>
  );
}

function Averages({ metrics }: Pick<SessionSheetProps, 'metrics'>) {
  const decimals = useTimeDecimals();
  if (!metrics) {
    return (
      <div className={styles.loadingAverages}>
        {METRICS.map(({ metric }) => (
          <div key={metric}>
            <Skeleton width={54} />
            <Skeleton width={150} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <table role="table" aria-label={t`Averages`} className={styles.table}>
      <thead role="rowgroup">
        <tr role="row" className={cx(styles.average, styles.titles)}>
          <td role="cell" />
          <th role="columnheader">
            <Trans>Now</Trans>
          </th>
          <th role="columnheader">
            <Trans>Best</Trans>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {metrics.map(({ metric, label, current, best }) => (
          <tr role="row" key={metric} className={styles.average}>
            <th role="rowheader" scope="row">
              {label}
            </th>
            <td role="cell">
              <Value value={current} decimals={decimals} />
            </td>
            <td role="cell">
              <Value value={best} decimals={decimals} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LoadingSolves() {
  return (
    <div className={styles.loadingSolves}>
      <p role="status" className="visually-hidden">
        <Trans>Loading your solves</Trans>
      </p>
      {Array.from({ length: SHOWN_SOLVES }, (_, index) => (
        <div key={index}>
          <Skeleton width={28} />
          <Skeleton width={170} />
        </div>
      ))}
    </div>
  );
}

function SolveTime({ solve }: { solve: TimedSolve }) {
  const decimals = useTimeDecimals();
  return (
    <span className={cx(solve.penalty === 'DNF' && styles.dnf)}>
      {formatResult(solve, decimals)}
    </span>
  );
}

function Value({
  value,
  decimals,
}: {
  value: Average;
  decimals: Parameters<typeof formatAverage>[1];
}) {
  if (value !== null) return formatAverage(value, decimals);
  return (
    <>
      <span aria-hidden="true" className={styles.none}>
        {formatAverage(value)}
      </span>
      <span className="visually-hidden">
        <Trans>Too few solves</Trans>
      </span>
    </>
  );
}

const SUMMARY: { metric: Metric; label: string; key: 'current' | 'best' }[] = [
  { metric: 'SINGLE', label: t`Best`, key: 'best' },
  { metric: 'AO5', label: 'Ao5', key: 'current' },
  { metric: 'AO12', label: 'Ao12', key: 'current' },
  { metric: 'AO50', label: 'Ao50', key: 'current' },
];
const SUMMARY_ROWS = 3;

function Summary({
  name,
  solves,
  total,
  metrics,
  personalBestId,
  lastId,
  unsavedIds,
  link,
  hasDetails = false,
  isExpanded = false,
  failure,
  note,
}: SessionSheetProps) {
  const decimals = useTimeDecimals();
  const shown = isExpanded ? solves : solves.slice(0, SUMMARY_ROWS);
  return (
    <>
      <div className={styles.head}>
        {name}
        {link ??
          (total === undefined
            ? !failure && <Skeleton width={96} />
            : total > 0 && <p className={styles.total}>{countOf(total, 'solve')}</p>)}
      </div>
      {failure ?? (
        <>
          {total === undefined && (
            <p role="status" className="visually-hidden">
              <Trans>Loading your solves</Trans>
            </p>
          )}
          <dl className={styles.summary}>
            {SUMMARY.map(({ metric, label, key }) => (
              <div key={metric}>
                <dt>{label}</dt>
                <dd>
                  {metrics ? (
                    <Value
                      value={metrics.find((item) => item.metric === metric)?.[key]}
                      decimals={decimals}
                    />
                  ) : (
                    <Skeleton width="100%" />
                  )}
                </dd>
              </div>
            ))}
          </dl>
          {(lastId || isExpanded) && total !== undefined && shown.length > 0 && (
            <ol aria-label={t`Last solves`} className={styles.lastSolves}>
              {shown.map((solve, index) => (
                <li key={solve.id}>
                  <span className={styles.number}>{total - index} </span>
                  <span className={styles.time}>
                    <MarkedTime
                      solve={solve}
                      isUnsaved={unsavedIds?.includes(solve.id)}
                      isBest={solve.id === personalBestId}
                      hasDetails={hasDetails}
                    />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      {note}
    </>
  );
}
