import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';

import { useAuthStore } from '@/features/identity';
import { type Course, coursesQuery } from '@/features/learning';
import { formatLongDay } from '@/shared/lib/formatDate';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { ButtonLink } from '@/shared/ui';

import { plansQuery, subscriptionQuery } from '../api/premiumApi';
import { formatPrice } from '../lib/prices';
import styles from './PremiumPage.module.css';

const LIST = new Intl.ListFormat('en-GB');

interface PlanRow {
  name: string;
  /** Whether it is included, or how much of it. */
  free: boolean | string;
  premium: boolean | string;
}

const ROWS: PlanRow[] = [
  { name: 'All algorithms and drills', free: true, premium: true },
  { name: 'Timer, sessions and solve history', free: true, premium: true },
  { name: 'Community, news and competitions', free: true, premium: true },
  { name: 'Stars, achievements and leaderboards', free: true, premium: true },
  { name: 'Statistics', free: 'Best times', premium: 'Best times and long-term trends' },
  { name: 'Weekly challenges', free: 'One every week', premium: 'All of them' },
];

/** The columns are too narrow for text here. */
const PHONE_ROWS: PlanRow[] = [
  { name: 'Algorithms and drills', free: true, premium: true },
  { name: 'Timer, sessions and history', free: true, premium: true },
  { name: 'Community and competitions', free: true, premium: true },
  { name: 'Stars and achievements', free: true, premium: true },
  { name: 'Best times', free: true, premium: true },
  { name: 'Long-term trends', free: false, premium: true },
  { name: 'All weekly challenges', free: false, premium: true },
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
    { ...named('Courses', false), free: true, premium: true },
    { ...named('Advanced courses', true), free: false, premium: true },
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
        <h1 className={styles.title}>Premium</h1>
        <p className={styles.lead}>
          Learning to solve the cube stays free. Premium adds advanced courses, all weekly
          challenges and trends over months.
        </p>
        {subscription ? (
          <div className={styles.actions}>
            <ButtonLink to="/account" kind="secondary">
              Your plan
            </ButtonLink>
            <p className={styles.price}>
              You have Premium
              {subscription.is_cancelled && ` until ${formatLongDay(subscription.period_ends_at)}`}.
            </p>
          </div>
        ) : (
          <div className={styles.actions}>
            <ButtonLink to="/premium/checkout">Get Premium</ButtonLink>
            {monthly && <p className={styles.price}>{formatPrice(monthly)} a month</p>}
          </div>
        )}
      </section>
      <div data-ground="sheet" className={styles.sheet}>
        <table className={styles.table}>
          <caption className="visually-hidden">What is in each plan</caption>
          <thead>
            <tr>
              <th scope="col" className={styles.heading}>
                {isPhone ? 'In each plan' : 'What is in each plan'}
              </th>
              <th scope="col">Free</th>
              <th scope="col">Premium</th>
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
        <Check role="img" aria-label="Included" size={22} className={styles.check} />
      ) : (
        <span className={styles.none}>
          <span aria-hidden="true">–</span>
          <span className="visually-hidden">Not included</span>
        </span>
      )}
    </td>
  );
}
