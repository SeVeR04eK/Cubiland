import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { useAuthStore } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import { type Decimals, formatResult, formatTime } from '@/features/solving';
import { ShareButton } from '@/features/sharing';
import { cx } from '@/shared/lib/cx';
import { formatClock, formatFullDay, formatLongDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { useAddressState } from '@/shared/lib/useAddressState';
import { USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, LinkButton, MatPage, Skeleton, TextLink } from '@/shared/ui';

import {
  COMPETITION_SOLVES,
  type CompetitionResult,
  competitionResultsQuery,
  type OwnCompetition,
  ownCompetitionQuery,
} from '../api/competitionApi';
import { leftOut } from '../lib/leftOut';
import { ordinal } from '../lib/ordinal';
import { formatWeek, weekAfter } from '../lib/weeks';
import styles from './CompetitionPage.module.css';
import { PersonName } from './PersonName';

const TIMER = '/community/competition/solve';

/** The results of the competition of a week, and the way to take part in this one. */
export function CompetitionPage() {
  usePageTitle('Weekly competition');
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  // Only another week than this one is in the address.
  const [week, setWeek] = useAddressState('week');
  const results = useQuery(competitionResultsQuery(week || undefined));
  const own = useQuery({ ...ownCompetitionQuery(), enabled: signedIn && !week });
  const { hasFailed, isRetrying, retry } = loadFailure(
    signedIn && !week ? [results, own] : [results],
  );

  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The competition did not load"
        text="The solves that you have saved are safe. Check your connection, then try again."
        actions={
          <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
            Load it again
          </Button>
        }
      />
    );
  }

  const shown = results.data;
  // The week after the last one that is over is this week.
  const later = shown && weekAfter(shown.week, 1);
  const isLast = later && new Date(`${weekAfter(shown.week, 2)}T00:00:00Z`) > new Date();
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <div className={styles.head}>
        <h1 className={styles.title}>
          {!shown || shown.is_running
            ? 'Competition of the week'
            : `Week of ${formatWeek(shown.week)}`}
        </h1>
        {shown && (
          <nav aria-label="Weeks" className={styles.weeks}>
            {!shown.is_first && (
              <LinkButton onClick={() => setWeek(weekAfter(shown.week, -1))}>
                Week before
              </LinkButton>
            )}
            {!shown.is_running && (
              <LinkButton onClick={() => setWeek(isLast ? '' : later!)}>
                {isLast ? 'This week' : 'Week after'}
              </LinkButton>
            )}
          </nav>
        )}
      </div>
      <div className={styles.part}>
        {shown && !shown.is_running ? (
          <p>This competition is over.</p>
        ) : signedIn ? (
          own.data && <OwnPart own={own.data} />
        ) : (
          <Rules>
            <ButtonLink to="/register">Create an account</ButtonLink>
          </Rules>
        )}
      </div>
      <Results results={shown?.items} isRunning={shown?.is_running ?? true} />
      <p className={styles.note}>
        {shown?.is_running &&
          `It ends on ${formatLongDay(shown.ends_at)} at ${formatClock(shown.ends_at)}. `}
        Everyone measures their own times, and nobody checks them.
      </p>
    </div>
  );
}

function Rules({ children }: { children: ReactNode }) {
  return (
    <>
      <p>
        Five solves, with the same five scrambles for everyone. The best and the worst are left out,
        and the other three make your average.
      </p>
      <div className={styles.action}>{children}</div>
    </>
  );
}

function OwnPart({
  own: { week, solves, average_ms, place, is_visible },
}: {
  own: OwnCompetition;
}) {
  const decimals = useTimeDecimals();
  if (solves.length === 0) {
    return (
      <Rules>
        <ButtonLink to={TIMER}>Start solving</ButtonLink>
      </Rules>
    );
  }
  if (solves.length < COMPETITION_SOLVES) {
    return (
      <>
        <p>
          You have done {solves.length} of {COMPETITION_SOLVES} solves. Only a complete result gets
          a place.
        </p>
        <div className={styles.action}>
          <ButtonLink to={TIMER}>Go on solving</ButtonLink>
        </div>
      </>
    );
  }
  const average = formatTimeOrDnf(average_ms, decimals);
  if (!is_visible) {
    return (
      <p>
        Your average is <strong>{average}</strong>. You are not ranked, because others do not see
        your profile. You can change that on your <TextLink to="/account">account page</TextLink>.
      </p>
    );
  }
  const outside = leftOut(solves);
  return (
    <>
      <p>
        You are <strong>{ordinal(place ?? 1)}</strong> with an average of {average}.
      </p>
      {average_ms !== null && (
        <div className={styles.action}>
          <ShareButton
            result={{
              title: `Weekly competition, ${ordinal(place ?? 1)} place`,
              puzzle: USUAL_PUZZLE,
              time: average,
              solves: solves.map((solve, index) => {
                const time = formatResult(solve, decimals);
                return { time: outside.includes(index) ? `(${time})` : time, scramble: null };
              }),
              date: `Week of ${formatFullDay(week)}`,
            }}
          />
        </div>
      )}
    </>
  );
}

const formatTimeOrDnf = (ms: number | null, decimals: Decimals) =>
  ms === null ? 'DNF' : formatTime(ms, decimals);

interface ResultsProps {
  results: CompetitionResult[] | undefined;
  isRunning: boolean;
}

function Results({ results, isRunning }: ResultsProps) {
  const decimals = useTimeDecimals();
  const username = useAuthStore((state) => state.user?.username);
  if (!results) {
    return (
      <div className={styles.results}>
        <p role="status" className="visually-hidden">
          Loading the results
        </p>
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} aria-hidden="true" className={styles.result}>
            <Skeleton width={20} />
            <Skeleton width={180} height={20} />
          </div>
        ))}
      </div>
    );
  }
  if (results.length === 0) {
    return (
      <p className={styles.empty}>
        {isRunning ? 'Nobody has a result yet. Be the first.' : 'Nobody took part that week.'}
      </p>
    );
  }
  return (
    // Safari forgets the meaning of a table that is laid out in another way.
    <table role="table" aria-label="Results" className={styles.results}>
      <thead role="rowgroup">
        <tr role="row" className={cx(styles.result, styles.titles)}>
          <th role="columnheader">
            <span className="visually-hidden">Place</span>
          </th>
          <th role="columnheader">
            <span className="visually-hidden">Name</span>
          </th>
          <th role="columnheader" className={styles.solves}>
            Solves
          </th>
          <th role="columnheader" className={styles.best}>
            Best
          </th>
          <th role="columnheader">Average</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {results.map(({ place, person, solves, best_ms, average_ms }) => {
          const isYou = person.username === username;
          const outside = leftOut(solves);
          return (
            <tr role="row" key={person.username} className={cx(styles.result, isYou && styles.you)}>
              <td role="cell" className={styles.place}>
                {place}
              </td>
              <th role="rowheader" scope="row" className={styles.person}>
                <PersonName person={person} isYou={isYou} />
              </th>
              <td role="cell" className={styles.solves}>
                {solves.map((solve, index) => {
                  const time = formatResult(solve, decimals);
                  return <span key={index}>{outside.includes(index) ? `(${time})` : time} </span>;
                })}
              </td>
              <td role="cell" className={styles.best}>
                {formatTimeOrDnf(best_ms, decimals)}
              </td>
              <td role="cell" className={styles.average}>
                {formatTimeOrDnf(average_ms, decimals)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
