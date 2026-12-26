import { numberWord, numberWordCapital } from '@/shared/lib/numberWords';
import { TextLink } from '@/shared/ui';

import type { AlgorithmSet } from '../lib/algorithms';
import { LIST_PATHS } from '../lib/paths';
import { EmptyCasePicture } from './CasePicture';
import styles from './NothingFound.module.css';

export interface NothingFoundProps {
  /** Empty if only the filter hides the cases. */
  query: string;
  /** The filter, such as "learned". */
  state?: string;
  set: AlgorithmSet;
  /** The other lists that have found something. */
  elsewhere: { set: AlgorithmSet; count: number; path: string }[];
}

/** "Two OLL cases and one F2L case match." */
function matchesIn(elsewhere: NothingFoundProps['elsewhere']): string {
  const parts = elsewhere.map(
    ({ set, count }, index) =>
      `${index === 0 ? numberWordCapital(count) : numberWord(count)} ${set} ${count === 1 ? 'case' : 'cases'}`,
  );
  const isOne = elsewhere.length === 1 && elsewhere[0]!.count === 1;
  return `${parts.join(' and ')} ${isOne ? 'matches' : 'match'}.`;
}

/** A search or a filter without a case in this list. Another list can still have some. */
export function NothingFound({ query, state, set, elsewhere }: NothingFoundProps) {
  const isElsewhere = elsewhere.length > 0;

  return (
    <section data-ground="sheet" className={styles.sheet}>
      <div className={styles.picture}>
        <EmptyCasePicture />
      </div>
      <div className={styles.about}>
        <h2 className={styles.title}>
          {state
            ? `No ${set} case${query && ` called “${query}”`} is marked “${state}”`
            : `No ${isElsewhere ? `${set} case` : 'case'} is called “${query}”`}
        </h2>
        <p className={styles.text}>
          {isElsewhere
            ? matchesIn(elsewhere)
            : state
              ? 'You can mark a case on its page.'
              : "Search for a name, such as T, Ga or Sune, or for moves, such as R U R'."}
        </p>
        <div className={styles.actions}>
          {elsewhere.map(({ set, count, path }) => (
            <TextLink key={set} to={path}>
              Show {count === 1 ? 'it' : 'them'} in {set}
            </TextLink>
          ))}
          <TextLink to={LIST_PATHS[set]}>Show all cases</TextLink>
        </div>
      </div>
    </section>
  );
}
