import { Outlet } from 'react-router';

import { pictureOf, useAuthStore } from '@/features/identity';
import { courseToContinue, useCourseList } from '@/features/learning';
import { formatFullDay } from '@/shared/lib/formatDate';
import { Avatar, ButtonLink, Tabs } from '@/shared/ui';

import styles from './ProfileLayout.module.css';

const TABS = [
  { to: '/profile', label: 'Achievements', end: true },
  { to: '/profile/stars', label: 'Stars and level' },
  { to: '/profile/coins', label: 'Coins' },
];

/** Who the user is, above the pages about what they have earned. */
export function ProfileLayout() {
  const user = useAuthStore((state) => state.user);
  const { entries } = useCourseList();
  // Signing out empties the store just before the guard leaves this page.
  if (!user) return null;

  const current = courseToContinue(entries ?? []);
  const isLearning = current?.progress?.lessons.some(({ status }) => status !== 'NOT_STARTED');
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <div className={styles.user}>
          <Avatar
            name={user.display_name}
            picture={pictureOf(user)}
            size={96}
            className={styles.picture}
          />
          <div className={styles.about}>
            <h1 className={styles.name}>{user.display_name}</h1>
            <p className={styles.since}>
              Cubing since {formatFullDay(user.created_at)}
              {isLearning && (
                <span className={styles.largeOnly}>. Learning {current?.course.title}.</span>
              )}
            </p>
          </div>
          <ButtonLink to="/account/edit" kind="secondary" size="small" className={styles.largeOnly}>
            Edit profile
          </ButtonLink>
        </div>
        <Tabs label="Profile" tabs={TABS} className={styles.tabs} />
      </div>
      <Outlet />
    </main>
  );
}
