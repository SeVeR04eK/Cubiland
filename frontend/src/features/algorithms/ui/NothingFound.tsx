import { Link } from 'react-router';

import { numberWordCapital } from '@/shared/lib/numberWords';

import type { AlgorithmSet } from '../lib/algorithms';
import { EmptyCasePicture } from './CasePicture';
import styles from './NothingFound.module.css';

export interface NothingFoundProps {
  query: string;
  set: AlgorithmSet;
  /** What the other list has found. */
  elsewhere: { set: AlgorithmSet; count: number; path: string };
  onShowAll: () => void;
}

/** A search without a case in this list. The other list can still have some. */
export function NothingFound({ query, set, elsewhere, onShowAll }: NothingFoundProps) {
  const { count, path } = elsewhere;
  const isElsewhere = count > 0;

  return (
    <section data-ground="sheet" className={styles.sheet}>
      <div className={styles.picture}>
        <EmptyCasePicture />
      </div>
      <div className={styles.about}>
        <h2 className={styles.title}>
          No {isElsewhere ? `${set} case` : 'case'} is called “{query}”
        </h2>
        <p className={styles.text}>
          {isElsewhere
            ? `${numberWordCapital(count)} ${elsewhere.set} ${count === 1 ? 'case matches' : 'cases match'}.`
            : "Search for a name, such as T, Ga or Sune, or for moves, such as R U R'."}
        </p>
        <div className={styles.actions}>
          {isElsewhere && (
            <Link to={path} className={styles.action}>
              Show {count === 1 ? 'it' : 'them'} in {elsewhere.set}
            </Link>
          )}
          <button type="button" className={styles.action} onClick={onShowAll}>
            Show all cases
          </button>
        </div>
      </div>
    </section>
  );
}
