import { cx } from '@/shared/lib/cx';
import { Button, StatusMessage } from '@/shared/ui';

import { type Average, formatAverage } from '../lib/averages';
import type { Decimals } from '../lib/formatTime';
import type { SessionStatistics } from '../model/useSessionStatistics';
import styles from './SessionAverages.module.css';

interface SessionAveragesProps {
  /** Unknown while the solves load. */
  statistics: SessionStatistics;
  /** How precise the times are shown. */
  decimals: Decimals;
  /** Loads what is missing again; set when that failed. */
  onRetry?: () => void;
}

/**
 * The current and best averages of the session. Each metric is a row; on wide
 * screens the rows stand side by side as columns, as in the design. The roles
 * keep it a table for screen readers in either form.
 */
export function SessionAverages({ statistics, decimals, onRetry }: SessionAveragesProps) {
  const { metrics, mean, dnfs } = statistics;

  return (
    <>
      <table role="table" aria-label="Averages of this session" className={styles.table}>
        <thead role="rowgroup">
          <tr role="row" className={styles.titles}>
            <th role="columnheader" scope="col">
              <span className={styles.corner}>Metric</span>
            </th>
            <th role="columnheader" scope="col">
              Current
            </th>
            <th role="columnheader" scope="col">
              Best
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {metrics.map(({ metric, label, current, best }) => (
            <tr role="row" key={metric}>
              <th role="rowheader" scope="row">
                {label}
              </th>
              <Value value={current} decimals={decimals} />
              <Value value={best} decimals={decimals} />
            </tr>
          ))}
          <tr role="row">
            <th role="rowheader" scope="row">
              Mean
            </th>
            <Value value={mean} decimals={decimals} both />
          </tr>
        </tbody>
      </table>
      {dnfs !== undefined && dnfs > 0 && (
        <p className={styles.caption}>
          The mean leaves out {dnfs} {dnfs === 1 ? 'DNF' : 'DNFs'}.
        </p>
      )}
      {onRetry && (
        <div className={styles.failed}>
          <StatusMessage tone="error">Not all averages could be loaded.</StatusMessage>
          <Button kind="secondary" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
    </>
  );
}

interface ValueProps {
  value: Average;
  decimals: Decimals;
  both?: boolean;
}

function Value({ value, decimals, both = false }: ValueProps) {
  return (
    <td
      role="cell"
      colSpan={both ? 2 : undefined}
      aria-colspan={both ? 2 : undefined}
      className={cx(both && styles.both)}
    >
      {value === null ? (
        <>
          <span aria-hidden="true">{formatAverage(value)}</span>
          <span className="visually-hidden">Too few solves</span>
        </>
      ) : (
        formatAverage(value, decimals)
      )}
    </td>
  );
}
