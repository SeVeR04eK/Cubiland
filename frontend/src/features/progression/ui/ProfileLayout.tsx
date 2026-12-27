import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Outlet } from 'react-router';

import { pictureOf, useAuthStore } from '@/features/identity';
import { courseToContinue, useCourseList } from '@/features/learning';
import { formatFullDay } from '@/shared/lib/formatDate';
import { Avatar, ButtonLink, Tabs } from '@/shared/ui';

import styles from './ProfileLayout.module.css';

const TABS = [
  { to: '/profile', label: t`Achievements`, end: true },
  { to: '/profile/stars', label: t`Stars and level` },
  { to: '/profile/coins', label: t`Coins` },
];

/** Who the user is, above the pages about what they have earned. */
export function ProfileLayout() {
  const user = useAuthStore((state) => state.user);
  const { entries } = useCourseList();
  // Signing out empties the store just before the guard leaves this page.
  if (!user) return null;

  const current = courseToContinue(entries ?? []);
  const isLearning = current?.progress?.lessons.some(({ status }) => status !== 'NOT_STARTED');
  const learning = isLearning && current?.course.title;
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
              <Trans>Cubing since {formatFullDay(user.created_at)}</Trans>
              {learning && (
                <span className={styles.largeOnly}>
                  <Trans>. Learning {learning}.</Trans>
                </span>
              )}
            </p>
          </div>
          <ButtonLink to="/account/edit" kind="secondary" size="small" className={styles.largeOnly}>
            <Trans>Edit profile</Trans>
          </ButtonLink>
        </div>
        <Tabs label={t`Profile`} tabs={TABS} className={styles.tabs} />
      </div>
      <Outlet />
    </main>
  );
}
