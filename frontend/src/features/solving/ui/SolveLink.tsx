import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { USUAL_PUZZLE } from '@/shared/lib/puzzles';

import { type SolveSource, sourceSearch } from '../lib/solveSource';
import styles from './SolveLink.module.css';

interface SolveLinkProps {
  solveId: string;
  /** Which solves the history lists beside it. */
  source?: SolveSource;
  children: ReactNode;
}

/**
 * Leads from the time of a solve to its details in the history. Its whole row can
 * be clicked: the nearest positioned element around it.
 */
export function SolveLink({ solveId, source = USUAL_PUZZLE, children }: SolveLinkProps) {
  return (
    <Link to={`/statistics/history/${solveId}${sourceSearch(source)}`} className={styles.link}>
      {children}
    </Link>
  );
}
