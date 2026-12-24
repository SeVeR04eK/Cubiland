import { Link } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import { formatResult, PersonalBestBadge, type Solve } from '@/features/solving';
import { formatRecentDateTime } from '@/shared/lib/formatDate';

import styles from './Overview.module.css';

interface RecentSolvesProps {
  /** Newest first; undefined when they could not be loaded. */
  solves: Solve[] | undefined;
  personalBestId: string | undefined;
}

/** The newest solves of all sessions. */
export function RecentSolves({ solves, personalBestId }: RecentSolvesProps) {
  const decimals = useTimeDecimals();

  return (
    <section aria-labelledby="recent-solves" className={styles.card}>
      <h2 id="recent-solves">Recent solves</h2>
      {!solves || solves.length === 0 ? (
        <p>{solves ? 'Solves you save will appear here.' : 'Your solves could not be loaded.'}</p>
      ) : (
        <>
          <table aria-labelledby="recent-solves" className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Recorded at</th>
                <th scope="col">Duration</th>
              </tr>
            </thead>
            <tbody>
              {solves.map((solve) => (
                <tr key={solve.id}>
                  <td>
                    <Link to={`/timer/history/${solve.id}?session=all`}>
                      <time dateTime={solve.solved_at}>
                        {formatRecentDateTime(solve.solved_at)}
                      </time>
                    </Link>
                  </td>
                  <td>
                    {solve.id === personalBestId && <PersonalBestBadge />}
                    {formatResult(solve, decimals)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Link to="/timer/history?session=all" className={styles.link}>
            Open solve history
          </Link>
        </>
      )}
    </section>
  );
}
