import { useQuery } from '@tanstack/react-query';
import { Outlet } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { countOf } from '@/shared/lib/countOf';
import { Tabs } from '@/shared/ui';

import { friendRequestsQuery } from '../api/friendApi';
import styles from './CommunityLayout.module.css';

const TABS = [
  { to: '/community', label: 'Leaderboards', end: true },
  { to: '/community/competition', label: 'Competition' },
  { to: '/community/challenges', label: 'Challenges' },
];

/** What the pages of the community share. */
export function CommunityLayout() {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { data: requests } = useQuery({ ...friendRequestsQuery(), enabled: signedIn });
  const friends = {
    to: '/community/friends',
    label: requests ? `Friends, ${countOf(requests, 'request')}` : 'Friends',
  };
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <Tabs label="Community" tabs={signedIn ? [...TABS, friends] : TABS} />
      </div>
      <Outlet />
    </main>
  );
}
