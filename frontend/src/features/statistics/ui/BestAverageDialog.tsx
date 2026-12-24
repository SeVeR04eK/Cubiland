import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import { DNF, formatResult, PersonalBestBadge, sessionsQuery, toAverage } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { formatRecentDateTime } from '@/shared/lib/formatDate';
import { Button, Dialog, StatusMessage } from '@/shared/ui';

import { bestSolvesQuery, type Metric } from '../api/bestSolves';
import { formatDuration } from '../lib/chart';
import styles from './BestAverageDialog.module.css';

interface BestAverageDialogProps {
  /** The average to show, with its name such as "Ao5"; closed without one. */
  average: { metric: Metric; label: string } | undefined;
  personalBestId: string;
  onClose: () => void;
}

/** Which solves a best average consists of, and which of them it leaves out. */
export function BestAverageDialog({ average, personalBestId, onClose }: BestAverageDialogProps) {
  const label = average?.label;
  const decimals = useTimeDecimals();
  const query = useQuery({
    ...bestSolvesQuery(average?.metric ?? 'AO5'),
    enabled: average !== undefined,
  });
  const sessions = useQuery(sessionsQuery());

  const best = toAverage(query.data?.result);
  const solves = query.data?.solves ?? [];
  const sessionId = solves[0]?.session_id;
  const sessionName = sessions.data?.find(({ id }) => id === sessionId)?.name;
  const leftOut = solves.filter((solve) => solve.is_left_out).length;

  // The solves from before stay when loading them again fails.
  const failedNote = query.isError && (
    <div className={styles.failed}>
      <StatusMessage tone="error">
        {`These solves could not be ${query.data ? 'updated' : 'loaded'}.`}
      </StatusMessage>
      <Button kind="secondary" onClick={() => void query.refetch()}>
        Retry
      </Button>
    </div>
  );

  let content;
  if (!query.data) {
    content = !query.isError && (
      <p role="status" className={styles.note}>
        Loading the solves…
      </p>
    );
  } else if (best === null) {
    content = <p className={styles.note}>No session has enough solves for an {label} yet.</p>;
  } else {
    content = (
      <>
        <div>
          <p className={styles.result}>{best === DNF ? 'DNF' : formatDuration(best, decimals)}</p>
          <p className={styles.note}>
            {solves.length} solves in a row
            {sessionName !== undefined && (
              <>
                {' '}
                in{' '}
                <Link to={`/timer/history?session=${sessionId}`} className={styles.session}>
                  {sessionName}
                </Link>
              </>
            )}
            .{' '}
            {leftOut === 0
              ? 'All of them count.'
              : leftOut === 2
                ? 'The fastest and the slowest, in brackets, do not count.'
                : `The ${leftOut / 2} fastest and the ${leftOut / 2} slowest, in brackets, do not count.`}
          </p>
        </div>
        <div className={styles.solves}>
          <table aria-label={`Solves of the best ${label}`} className={styles.table}>
            <thead>
              <tr>
                <th scope="col" className={styles.number}>
                  #
                </th>
                <th scope="col">Time</th>
                <th scope="col" className={styles.recorded}>
                  Recorded at
                </th>
              </tr>
            </thead>
            <tbody>
              {solves.map((solve, index) => {
                const result = formatResult(solve, decimals);
                return (
                  <tr key={solve.id}>
                    <td className={styles.number}>{index + 1}</td>
                    <td className={cx(styles.time, solve.is_left_out && styles.leftOut)}>
                      {solve.is_left_out ? `(${result})` : result}
                      {solve.id === personalBestId && <PersonalBestBadge />}
                    </td>
                    <td className={styles.recorded}>
                      <Link
                        to={`/timer/history/${solve.id}?session=${solve.session_id}`}
                        className={styles.solve}
                      >
                        {formatRecentDateTime(solve.solved_at)}
                        <span className="visually-hidden">, details of {result}</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  return (
    <Dialog open={average !== undefined} onClose={onClose} title={`Best ${label}`}>
      {failedNote}
      {content}
    </Dialog>
  );
}
