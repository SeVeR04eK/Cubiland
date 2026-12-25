import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMatch } from 'react-router';

import { useAddressState } from '@/shared/lib/useAddressState';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, Tabs } from '@/shared/ui';

import type { AlgorithmSet } from '../lib/algorithms';
import { findAlgorithms } from '../lib/findAlgorithms';
import styles from './AlgorithmsPage.module.css';
import { NothingFound } from './NothingFound';
import { OllCases } from './OllCases';
import { PllCases } from './PllCases';
import { SearchField } from './SearchField';

const LEADS: Record<AlgorithmSet, string> = {
  PLL: 'The last step of CFOP: 21 ways the top pieces can be out of place, and one sequence for each.',
  OLL: 'Turn the whole top yellow in one go: 57 patterns, grouped by the shape you see.',
};
const PATHS: Record<AlgorithmSet, string> = { PLL: '/algorithms', OLL: '/algorithms/oll' };

/** Every case of the last layer, in two lists that are searched together. */
export function AlgorithmsPage() {
  const isPhone = usePhoneLayout();
  const set: AlgorithmSet = useMatch(PATHS.OLL) ? 'OLL' : 'PLL';
  const other: AlgorithmSet = set === 'PLL' ? 'OLL' : 'PLL';
  const [query, setQuery] = useAddressState('q');
  const [isOpened, setIsOpened] = useState(query !== '');
  // A search never goes on out of sight, also when the window gets narrow.
  const isSearchOpen = isOpened || query !== '';
  usePageTitle(`${set} algorithms`);

  const found = useMemo(() => {
    const algorithms = findAlgorithms(query);
    const of = (name: AlgorithmSet) => algorithms.filter((algorithm) => algorithm.set === name);
    return { PLL: of('PLL'), OLL: of('OLL') };
  }, [query]);
  const pathTo = (name: AlgorithmSet) =>
    PATHS[name] + (query && `?${new URLSearchParams({ q: query })}`);

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <div className={styles.about}>
          <h1 className={styles.title}>Algorithms</h1>
          {!isPhone && <p className={styles.lead}>{LEADS[set]}</p>}
        </div>
        {isPhone && (
          <Button
            kind="secondary"
            size="small"
            aria-label="Search"
            aria-expanded={isSearchOpen}
            icon={<Search size={20} />}
            className={styles.searchButton}
            onClick={() => {
              if (query) setQuery('');
              setIsOpened(!isSearchOpen);
            }}
          />
        )}
        {(!isPhone || isSearchOpen) && (
          <div className={styles.search}>
            <SearchField value={query} autoFocus={isPhone && !query} onChange={setQuery} />
          </div>
        )}
        <Tabs
          label="Algorithms"
          tabs={[
            { to: pathTo('PLL'), label: 'PLL', count: found.PLL.length, end: true },
            { to: pathTo('OLL'), label: 'OLL', count: found.OLL.length },
          ]}
          className={styles.tabs}
        />
      </div>
      <p role="status" className="visually-hidden">
        {query && `Found: ${found.PLL.length} PLL, ${found.OLL.length} OLL`}
      </p>
      {found[set].length === 0 ? (
        <NothingFound
          query={query.trim()}
          set={set}
          elsewhere={{ set: other, count: found[other].length, path: pathTo(other) }}
          onShowAll={() => setQuery('')}
        />
      ) : set === 'PLL' ? (
        <PllCases algorithms={found.PLL} />
      ) : (
        <OllCases algorithms={found.OLL} />
      )}
    </main>
  );
}
