import { useQuery } from '@tanstack/react-query';
import { Outlet, useLocation } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { NEWS_PATH, newsQuery } from '@/features/news';
import { useFeature } from '@/services/features';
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
  const hasChat = useFeature('chat');
  // Without an article there is nothing to open.
  const { data: news } = useQuery(newsQuery(1));
  const isNews = useLocation().pathname === NEWS_PATH;
  const friends = {
    to: '/community/friends',
    label: requests ? `Friends, ${countOf(requests, 'request')}` : 'Friends',
  };
  const tabs = [
    ...TABS,
    ...(signedIn ? [friends] : []),
    ...(signedIn && hasChat ? [{ to: '/community/chat', label: 'Chat' }] : []),
    ...(isNews || news?.items.length ? [{ to: NEWS_PATH, label: 'News' }] : []),
  ];
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <Tabs label="Community" tabs={tabs} />
      </div>
      <Outlet />
    </main>
  );
}
