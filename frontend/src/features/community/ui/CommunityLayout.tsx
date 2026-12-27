import { Outlet } from 'react-router';

import { Tabs } from '@/shared/ui';

import styles from './CommunityLayout.module.css';

const TABS = [
  { to: '/community', label: 'Leaderboards', end: true },
  { to: '/community/competition', label: 'Competition' },
  { to: '/community/challenges', label: 'Challenges' },
];

/** What the pages of the community share. */
export function CommunityLayout() {
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <Tabs label="Community" tabs={TABS} />
      </div>
      <Outlet />
    </main>
  );
}
