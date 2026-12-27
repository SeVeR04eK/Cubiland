import { plural, t } from '@lingui/core/macro';
import { useQuery } from '@tanstack/react-query';
import { Outlet, useLocation } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { NEWS_PATH, newsQuery } from '@/features/news';
import { useFeature } from '@/services/features';
import { Tabs } from '@/shared/ui';

import { friendRequestsQuery } from '../api/friendApi';
import styles from './CommunityLayout.module.css';

const TABS = [
  { to: '/community', label: t`Leaderboards`, end: true },
  { to: '/community/competition', label: t`Competition` },
  { to: '/community/challenges', label: t`Challenges` },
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
    label: plural(requests ?? 0, {
      0: 'Friends',
      one: 'Friends, # request',
      other: 'Friends, # requests',
    }),
  };
  const tabs = [
    ...TABS,
    ...(signedIn ? [friends] : []),
    ...(signedIn && hasChat ? [{ to: '/community/chat', label: t`Chat` }] : []),
    ...(isNews || news?.items.length ? [{ to: NEWS_PATH, label: t`News` }] : []),
  ];
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <Tabs label={t`Community`} tabs={tabs} />
      </div>
      <Outlet />
    </main>
  );
}
