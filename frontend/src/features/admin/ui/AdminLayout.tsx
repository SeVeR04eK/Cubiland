import { Outlet } from 'react-router';

import { Tabs } from '@/shared/ui';

import styles from './AdminLayout.module.css';

const TABS = [
  { to: '/admin', label: 'Courses', end: true },
  { to: '/admin/news', label: 'News' },
  { to: '/admin/visits', label: 'Visits' },
  { to: '/admin/reports', label: 'Reports' },
];

/** What the first pages of the admin panel share. */
export function AdminLayout() {
  return (
    <>
      <div data-ground="mat" className={styles.head}>
        <Tabs label="Admin panel" tabs={TABS} />
      </div>
      <Outlet />
    </>
  );
}
