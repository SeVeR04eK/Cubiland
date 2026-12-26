import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { coursesQuery } from '@/features/learning';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { formatLongDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Choice } from '@/shared/ui';

import { visitsQuery } from '../api/queries';
import type { NamedCount, VisitReport } from '../api/types';
import { pageNames } from '../lib/pageNames';
import { AdminFailure, AdminLoading, AdminPage } from './AdminPage';
import styles from './VisitsPage.module.css';

const PERIODS = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
] as const;
type Period = (typeof PERIODS)[number]['value'];

/** Enough to see what matters; the rest is a long tail of single visits. */
const SHOWN = 15;

/** How many people come to the site, what they open, and where they come from. */
export function VisitsPage() {
  usePageTitle('Visits');
  const [period, setPeriod] = useState<Period>(30);
  const visits = useQuery({
    ...visitsQuery(period),
    placeholderData: (previous: VisitReport | undefined) => previous,
  });
  // Only for the names of the pages, so the report does not wait for them.
  const courses = useQuery(coursesQuery());
  const { hasFailed, ...failure } = loadFailure([visits]);

  if (hasFailed) return <AdminFailure title="The visits did not load" {...failure} />;
  if (!visits.data) return <AdminLoading what="the visits" />;

  const { days, pages, referrers } = visits.data;
  const nameOf = pageNames(courses.data ?? []);
  return (
    <AdminPage>
      <div className={styles.head}>
        <h1 className={styles.title}>Visits</h1>
        <Choice label="Period" options={PERIODS} value={period} onChange={setPeriod} />
      </div>
      <Days days={days} />
      <div className={styles.columns}>
        <Counts
          title="Pages"
          none="Nobody has opened a page in this time."
          counts={pages.map(({ name, count }) => ({ name: nameOf(name), count }))}
        />
        <Counts
          title="Where people come from"
          none="Nobody has come from another site in this time."
          counts={referrers}
        />
      </div>
    </AdminPage>
  );
}

/** One column for every day. The text above says what the chosen day was like. */
function Days({ days }: { days: VisitReport['days'] }) {
  const [pointed, setPointed] = useState<string>();
  const shown = days.find(({ day }) => day === pointed) ?? days[0];
  const most = Math.max(...days.map(({ visitors }) => visitors));
  if (!shown) return null;

  return (
    <section aria-labelledby="days" className={styles.days}>
      <h2 id="days" className={styles.heading}>
        Visitors a day
      </h2>
      <p className={styles.shown}>
        <strong>{nameOfDay(shown.day)}:</strong> {countOf(shown.visitors, 'visitor')},{' '}
        {countOf(shown.views, 'page')}
      </p>
      {most > 0 && (
        <div
          aria-hidden="true"
          className={styles.chart}
          onPointerLeave={() => setPointed(undefined)}
        >
          <span className={styles.most}>{most.toLocaleString('en-GB')}</span>
          {days.toReversed().map(({ day, visitors }) => (
            <div
              key={day}
              className={cx(styles.day, day === shown.day && styles.dayShown)}
              onPointerEnter={() => setPointed(day)}
            >
              <span className={styles.column} style={{ height: `${(visitors / most) * 100}%` }} />
            </div>
          ))}
        </div>
      )}
      {most > 0 && (
        <p aria-hidden="true" className={styles.ends}>
          <span>{nameOfDay(days.at(-1)!.day)}</span>
          <span>{nameOfDay(days[0]!.day)}</span>
        </p>
      )}
      {/* Around the table, because a table is never smaller than its cells. */}
      <div className="visually-hidden">
        <table>
          <caption>Visitors and opened pages of each day</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Visitors</th>
              <th scope="col">Pages</th>
            </tr>
          </thead>
          <tbody>
            {days.map(({ day, visitors, views }) => (
              <tr key={day}>
                <th scope="row">{nameOfDay(day)}</th>
                <td>{visitors}</td>
                <td>{views}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.note}>
        Someone who comes on two days counts on both. The days are those of UTC.
      </p>
    </section>
  );
}

// At noon, so that it is the same day in every time zone.
const nameOfDay = (day: string) => formatLongDay(`${day}T12:00:00`);

interface CountsProps {
  title: string;
  none: string;
  /** The highest first. */
  counts: NamedCount[];
}

function Counts({ title, none, counts }: CountsProps) {
  const most = counts[0]?.count ?? 1;
  return (
    <section aria-label={title}>
      <h2 className={styles.heading}>{title}</h2>
      {counts.length === 0 ? (
        <p className={styles.note}>{none}</p>
      ) : (
        <ol className={styles.counts}>
          {counts.slice(0, SHOWN).map(({ name, count }) => (
            <li key={name} className={styles.count}>
              <span className={styles.name}>{name}</span>
              <span>{count.toLocaleString('en-GB')}</span>
              <span
                aria-hidden="true"
                className={styles.bar}
                style={{ width: `${(count / most) * 100}%` }}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
