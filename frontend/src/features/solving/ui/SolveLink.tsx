import type { ReactNode } from 'react';
import { Link } from 'react-router';

import styles from './SolveLink.module.css';

interface SolveLinkProps {
  solveId: string;
  /** Lists only the solves of this session beside it. */
  sessionId?: string | null;
  children: ReactNode;
}

/**
 * Leads from the time of a solve to its details in the history. Its whole row can
 * be clicked: the nearest positioned element around it.
 */
export function SolveLink({ solveId, sessionId, children }: SolveLinkProps) {
  const search = sessionId ? `?${new URLSearchParams({ session: sessionId })}` : '';
  return (
    <Link to={`/statistics/history/${solveId}${search}`} className={styles.link}>
      {children}
    </Link>
  );
}
