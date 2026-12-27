import { LOCALE } from '@/shared/i18n';
import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';

import { useAuthStore } from '@/features/identity';
import { type Course, coursesQuery, videoFrom, VideoPlayer } from '@/features/learning';
import { SOLVED_CUBE } from '@/shared/lib/cubeState';
import { formatLongDay } from '@/shared/lib/formatDate';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { ButtonLink } from '@/shared/ui';

import { plansQuery, subscriptionQuery } from '../api/premiumApi';
import { formatPrice } from '../lib/prices';
import styles from './PremiumPage.module.css';

/** A short video for everyone to try. */
const SAMPLE = videoFrom(
  [
    {
      title: t`Four moves`,
      scenes: [
        {
          type: 'moves',
          notation: "R U R' U'",
          description: t`After six rounds of these four moves, the cube is solved again.`,
        },
      ],
    },
  ],
  { cube: { state: SOLVED_CUBE }, isResult: false },
);

const LIST = new Intl.ListFormat(LOCALE);

interface PlanRow {
  name: string;
  /** Whether it is included, or how much of it. */
  free: boolean | string;
  premium: boolean | string;
}

const ROWS: PlanRow[] = [
  { name: t`All algorithms and drills`, free: true, premium: true },
  { name: t`Video for every lesson with moves`, free: false, premium: true },
  { name: t`Timer, sessions and solve history`, free: true, premium: true },
  { name: t`Community, news and competitions`, free: true, premium: true },
  { name: t`Stars, achievements and leaderboards`, free: true, premium: true },
  { name: t`Statistics`, free: t`Best times`, premium: t`Best times and long-term trends` },
  { name: t`Weekly challenges`, free: t`One every week`, premium: t`All of them` },
];

/** The columns are too narrow for text here. */
const PHONE_ROWS: PlanRow[] = [
  { name: t`Algorithms and drills`, free: true, premium: true },
  { name: t`Timer, sessions and history`, free: true, premium: true },
  { name: t`Community and competitions`, free: true, premium: true },
  { name: t`Stars and achievements`, free: true, premium: true },
  { name: t`Best times`, free: true, premium: true },
  { name: t`Video lessons`, free: false, premium: true },
  { name: t`Long-term trends`, free: false, premium: true },
  { name: t`All weekly challenges`, free: false, premium: true },
];

/** Which courses are in each plan; administrators decide that. */
function courseRows(courses: Course[] | undefined): PlanRow[] {
  const named = (name: string, isPremium: boolean) => {
    const titles = courses
      ?.filter(({ needs_premium }) => needs_premium === isPremium)
      .map(({ title }) => title);
    return {
      name: titles ? `${name}: ${LIST.format(titles)}` : name,
      isEmpty: titles?.length === 0,
    };
  };
  return [
    { ...named(t`Courses`, false), free: true, premium: true },
    { ...named(t`Advanced courses`, true), free: false, premium: true },
  ].filter(({ isEmpty }) => !isEmpty);
}

/** What Premium adds, and what stays free. */
export function PremiumPage() {
  usePageTitle('Premium');
  const isPhone = usePhoneLayout();
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const subscription = useQuery({ ...subscriptionQuery(), enabled: signedIn }).data;
  const courses = useQuery(coursesQuery()).data;
  const monthly = useQuery(plansQuery()).data?.find(({ plan }) => plan === 'MONTHLY');

  return (
    <main className={styles.page}>
      <section data-ground="mat" className={styles.mat}>
        <div>
          <h1 className={styles.title}>
            <Trans>Every step on video</Trans>
          </h1>
          <p className={styles.lead}>
            <Trans>
              Learning to solve the cube stays free. Premium adds video lessons, advanced courses,
              all weekly challenges and trends over months.
            </Trans>
          </p>
          {subscription ? (
            <div className={styles.actions}>
              <ButtonLink to="/account" kind="secondary">
                <Trans>Your plan</Trans>
              </ButtonLink>
              <p className={styles.price}>
                {subscription.is_cancelled
                  ? t`You have Premium until ${formatLongDay(subscription.period_ends_at)}.`
                  : t`You have Premium.`}
              </p>
            </div>
          ) : (
            <div className={styles.actions}>
              <ButtonLink to="/premium/checkout">
                <Trans>Get Premium</Trans>
              </ButtonLink>
              {monthly && (
                <p className={styles.price}>
                  <Trans>{formatPrice(monthly)} a month</Trans>
                </p>
              )}
            </div>
          )}
        </div>
        <VideoPlayer
          video={SAMPLE}
          label={t`A sample of a video lesson`}
          className={styles.video}
        />
      </section>
      <div data-ground="sheet" className={styles.sheet}>
        <table className={styles.table}>
          <caption className="visually-hidden">
            <Trans>What is in each plan</Trans>
          </caption>
          <thead>
            <tr>
              <th scope="col" className={styles.heading}>
                {isPhone ? t`In each plan` : t`What is in each plan`}
              </th>
              <th scope="col">
                <Trans>Free</Trans>
              </th>
              <th scope="col">
                <Trans>Premium</Trans>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...courseRows(courses), ...(isPhone ? PHONE_ROWS : ROWS)].map(
              ({ name, free, premium }) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <Included value={free} />
                  <Included value={premium} />
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function Included({ value }: { value: boolean | string }) {
  if (typeof value === 'string') return <td>{value}</td>;
  return (
    <td>
      {value ? (
        <Check role="img" aria-label={t`Included`} size={22} className={styles.check} />
      ) : (
        <span className={styles.none}>
          <span aria-hidden="true">–</span>
          <span className="visually-hidden">
            <Trans>Not included</Trans>
          </span>
        </span>
      )}
    </td>
  );
}
