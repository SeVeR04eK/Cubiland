import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMatch } from 'react-router';

import { useAddressState } from '@/shared/lib/useAddressState';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, Tabs } from '@/shared/ui';

import type { AlgorithmSet } from '../lib/algorithms';
import { findAlgorithms } from '../lib/findAlgorithms';
import { isMarkState, labelOf, stateOf } from '../lib/marks';
import { LIST_PATHS } from '../lib/paths';
import { useMarks } from '../model/useMarks';
import styles from './AlgorithmsPage.module.css';
import { MarkFilter } from './MarkFilter';
import { NothingFound } from './NothingFound';
import { OllCases } from './OllCases';
import { PllCases } from './PllCases';
import { SearchField } from './SearchField';

const LEADS: Record<AlgorithmSet, string> = {
  PLL: 'The last step of CFOP: 21 ways the top pieces can be out of place, and one sequence for each.',
  OLL: 'Turn the whole top yellow in one go: 57 patterns, grouped by the shape you see.',
};

/** Every case of the last layer, in two lists that are searched together. */
export function AlgorithmsPage() {
  const isPhone = usePhoneLayout();
  const set: AlgorithmSet = useMatch(LIST_PATHS.OLL) ? 'OLL' : 'PLL';
  const other: AlgorithmSet = set === 'PLL' ? 'OLL' : 'PLL';
  const [query, setQuery] = useAddressState('q');
  const [show, setShow] = useAddressState('show');
  const marks = useMarks();
  const [isOpened, setIsOpened] = useState(query !== '');
  // A search never goes on out of sight, also when the window gets narrow.
  const isSearchOpen = isOpened || query !== '';
  usePageTitle(`${set} algorithms`);

  const found = useMemo(() => {
    const algorithms = findAlgorithms(query);
    const of = (name: AlgorithmSet) => algorithms.filter((algorithm) => algorithm.set === name);
    return { PLL: of('PLL'), OLL: of('OLL') };
  }, [query]);
  // A visitor has no marks, also if the address asks for some.
  const state = marks && isMarkState(show) ? show : undefined;
  const shownOf = (name: AlgorithmSet) =>
    state ? found[name].filter(({ id }) => stateOf(marks?.of(id)) === state) : found[name];
  const hasMarks = marks && [...found.PLL, ...found.OLL].some(({ id }) => marks.of(id));

  const shown = new URLSearchParams({ ...(query && { q: query }), ...(state && { show: state }) });
  const pathTo = (name: AlgorithmSet) => LIST_PATHS[name] + (shown.size > 0 ? `?${shown}` : '');
  const cases = {
    algorithms: shownOf(set),
    shown,
    marks,
    // There is nothing to choose from before the first mark.
    filter: marks && (hasMarks || state) && (
      <MarkFilter
        algorithms={found[set]}
        marks={marks}
        chosen={state}
        onChoose={(chosen) => setShow(chosen ?? '')}
      />
    ),
  };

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
            { to: pathTo('PLL'), label: 'PLL', count: shownOf('PLL').length, end: true },
            { to: pathTo('OLL'), label: 'OLL', count: shownOf('OLL').length },
          ]}
          className={styles.tabs}
        />
      </div>
      <p role="status" className="visually-hidden">
        {(query || state) && `Found: ${shownOf('PLL').length} PLL, ${shownOf('OLL').length} OLL`}
      </p>
      {cases.algorithms.length === 0 ? (
        <NothingFound
          query={query.trim()}
          state={state && labelOf(state)}
          set={set}
          elsewhere={{ set: other, count: shownOf(other).length, path: pathTo(other) }}
        />
      ) : set === 'PLL' ? (
        <PllCases {...cases} />
      ) : (
        <OllCases {...cases} />
      )}
    </main>
  );
}
