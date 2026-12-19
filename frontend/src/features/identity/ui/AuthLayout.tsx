import { Outlet } from 'react-router';

import { AppHeader, HeaderLink, HeaderSeparator } from '@/shared/ui';

import styles from './AuthLayout.module.css';

/** Frame of the signed-out screens: the global header with sign-in and registration links. */
export function AuthLayout() {
  return (
    <div className={styles.layout}>
      <AppHeader>
        <HeaderLink to="/login">Sign in</HeaderLink>
        <HeaderSeparator />
        <HeaderLink to="/register">Create account</HeaderLink>
      </AppHeader>
      <Outlet />
    </div>
  );
}
