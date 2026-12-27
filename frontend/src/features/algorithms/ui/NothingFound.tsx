import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { numberWordCapital } from '@/shared/lib/numberWords';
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

/** "Two OLL cases match. One F2L case matches." */
function matchesIn(elsewhere: NothingFoundProps['elsewhere']): string {
  return elsewhere
    .map(({ set, count }) => {
      const number = numberWordCapital(count);
      return plural(count, {
        one: `${number} ${set} case matches.`,
        other: `${number} ${set} cases match.`,
      });
    })
    .join(' ');
}

/** A search or a filter without a case in this list. Another list can still have some. */
export function NothingFound({ query, state, set, elsewhere }: NothingFoundProps) {
  const isElsewhere = elsewhere.length > 0;
  let title;
  if (state && query) title = t`No ${set} case called “${query}” is marked “${state}”`;
  else if (state) title = t`No ${set} case is marked “${state}”`;
  else if (isElsewhere) title = t`No ${set} case is called “${query}”`;
  else title = t`No case is called “${query}”`;

  return (
    <section data-ground="sheet" className={styles.sheet}>
      <div className={styles.picture}>
        <EmptyCasePicture />
      </div>
      <div className={styles.about}>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.text}>
          {isElsewhere
            ? matchesIn(elsewhere)
            : state
              ? t`You can mark a case on its page.`
              : t`Search for a name, such as T, Ga or Sune, or for moves, such as R U R'.`}
        </p>
        <div className={styles.actions}>
          {elsewhere.map(({ set, count, path }) => (
            <TextLink key={set} to={path}>
              {plural(count, { one: `Show it in ${set}`, other: `Show them in ${set}` })}
            </TextLink>
          ))}
          <TextLink to={LIST_PATHS[set]}>
            <Trans>Show all cases</Trans>
          </TextLink>
        </div>
      </div>
    </section>
  );
}
