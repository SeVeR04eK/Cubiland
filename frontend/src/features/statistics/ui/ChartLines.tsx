import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { type Decimals, formatTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { Checkbox } from '@/shared/ui';

import { type LineName, showLine } from '../model/hiddenLines';
import styles from './SolveTimesChart.module.css';

export interface ChartLine {
  name: LineName;
  label: string;
  color: string;
  /** Its time where the pointer is; null for a DNF, undefined without one. */
  time: number | null | undefined;
}

interface ChartLinesProps {
  lines: ChartLine[];
  hidden: readonly LineName[];
  /** Which times these are: "Latest", or the day under the pointer. */
  when: string;
  decimals: Decimals;
}

/** What each line of the chart is, with a tick to show or hide it. */
export function ChartLines({ lines, hidden, when, decimals }: ChartLinesProps) {
  return (
    <div role="group" aria-label={t`Lines in the chart`} className={styles.lines}>
      <p aria-hidden="true" className={styles.linesHead}>
        <span>
          <Trans>Lines</Trans>
        </span>
        <span>{when}</span>
      </p>
      {lines.map(({ name, label, color, time }) => {
        const isShown = !hidden.includes(name);
        return (
          <Checkbox
            key={name}
            checked={isShown}
            onChange={(checked) => showLine(name, checked)}
            color={color}
            className={cx(styles.lineName, !isShown && styles.off)}
          >
            {label}
            {name === 'mean' && (
              <svg aria-hidden="true" width="24" height="4" className={styles.dashes}>
                <path d="M1 2H23" className={styles.mean} />
              </svg>
            )}
            <span className={styles.lineTime}>
              {time === undefined ? '–' : time === null ? 'DNF' : formatTime(time, decimals)}
            </span>
          </Checkbox>
        );
      })}
    </div>
  );
}
