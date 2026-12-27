import { withinSentence } from '@/shared/i18n';
import { ph, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Printer, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation } from 'react-router';

import { useAddressState } from '@/shared/lib/useAddressState';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, LinkButton, Tabs } from '@/shared/ui';

import type { AlgorithmSet } from '../lib/algorithms';
import { findAlgorithms } from '../lib/findAlgorithms';
import { isMarkState, labelOf, stateOf } from '../lib/marks';
import { LIST_PATHS } from '../lib/paths';
import { useMarks } from '../model/useMarks';
import { usePrinting } from '../model/usePrinting';
import styles from './AlgorithmsPage.module.css';
import { MarkFilter } from './MarkFilter';
import { NothingFound } from './NothingFound';
import { PictureCases } from './PictureCases';
import { PllCases } from './PllCases';
import { PrintSheet } from './PrintSheet';
import { SearchField } from './SearchField';

const LEADS: Record<AlgorithmSet, string> = {
  PLL: t`The last step of CFOP: 21 ways the top pieces can be out of place, and the moves for each.`,
  OLL: t`Turn the whole top yellow in one go: 57 patterns, grouped by the shape you see.`,
  F2L: t`Bring a corner and its edge into their slot together: 41 ways they can lie, and the moves for each.`,
};

/** In the order of the tabs. */
const SETS = Object.keys(LEADS) as AlgorithmSet[];

/** What stands over the cases on paper: "OLL algorithms, learning". */
const sheetTitle = (set: AlgorithmSet, state: string | undefined, query: string) =>
  [t`${set} algorithms`, state && withinSentence(state), query && `“${query}”`]
    .filter(Boolean)
    .join(', ');

/** Every case, in three lists that are searched together. */
export function AlgorithmsPage() {
  const isPhone = usePhoneLayout();
  const { pathname } = useLocation();
  const set = SETS.find((name) => LIST_PATHS[name] === pathname) ?? 'PLL';
  const [query, setQuery] = useAddressState('q');
  const [show, setShow] = useAddressState('show');
  const marks = useMarks();
  const [isOpened, setIsOpened] = useState(query !== '');
  // A search never goes on out of sight, also when the window gets narrow.
  const isSearchOpen = isOpened || query !== '';
  usePageTitle(t`${set} algorithms`);
  const isPrinting = usePrinting();

  const found = useMemo(() => {
    const algorithms = findAlgorithms(query);
    const of = (name: AlgorithmSet) => algorithms.filter((algorithm) => algorithm.set === name);
    return { PLL: of('PLL'), OLL: of('OLL'), F2L: of('F2L') };
  }, [query]);
  // A visitor has no marks, also if the address asks for some.
  const state = marks && isMarkState(show) ? show : undefined;
  const shownOf = (name: AlgorithmSet) =>
    state ? found[name].filter(({ id }) => stateOf(marks?.of(id)) === state) : found[name];
  const hasMarks = marks && SETS.some((name) => found[name].some(({ id }) => marks.of(id)));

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

  const print = (
    <LinkButton className={styles.print} onClick={() => window.print()}>
      <Printer aria-hidden="true" size={18} />
      <Trans>Print</Trans>
    </LinkButton>
  );

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <div className={styles.about}>
          <h1 className={styles.title}>
            <Trans>Algorithms</Trans>
          </h1>
          {!isPhone && <p className={styles.lead}>{LEADS[set]}</p>}
        </div>
        {isPhone && (
          <Button
            kind="secondary"
            size="small"
            aria-label={t`Search`}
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
          label={t`Algorithms`}
          tabs={SETS.map((name) => ({
            to: pathTo(name),
            label: name,
            count: shownOf(name).length,
            end: name === 'PLL',
          }))}
          className={styles.tabs}
        />
        {!isPhone && cases.algorithms.length > 0 && print}
      </div>
      <p role="status" className="visually-hidden">
        {(query || state) &&
          t`Found: ${ph({ cases: SETS.map((name) => `${shownOf(name).length} ${name}`).join(', ') })}`}
      </p>
      {cases.algorithms.length === 0 ? (
        <NothingFound
          query={query.trim()}
          state={state && labelOf(state)}
          set={set}
          elsewhere={SETS.filter((name) => name !== set && shownOf(name).length > 0).map(
            (name) => ({
              set: name,
              count: shownOf(name).length,
              path: pathTo(name),
            }),
          )}
        />
      ) : set === 'PLL' ? (
        <PllCases {...cases} />
      ) : (
        <PictureCases {...cases} />
      )}
      {isPhone && cases.algorithms.length > 0 && <div className={styles.foot}>{print}</div>}
      {isPrinting && (
        <PrintSheet
          title={sheetTitle(set, state && labelOf(state), query.trim())}
          algorithms={cases.algorithms}
        />
      )}
    </main>
  );
}
