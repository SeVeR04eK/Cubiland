import { Outlet, useLocation } from 'react-router';

import { AppHeader, HeaderLink, HeaderSeparator } from '@/shared/ui';

import type { LoginLocationState } from '../lib/redirect';
import styles from './AuthLayout.module.css';

/** Frame of the signed-out screens: the global header with sign-in and registration links. */
export function AuthLayout() {
  // Keep the page the guard saved, so signing in from the header link still
  // returns there.
  const from = (useLocation().state as LoginLocationState | null)?.from;
  const loginState: LoginLocationState | undefined = from ? { from } : undefined;

  return (
    <div className={styles.layout}>
      <AppHeader>
        <HeaderLink to="/login" state={loginState}>
          Sign in
        </HeaderLink>
        <HeaderSeparator />
        <HeaderLink to="/register">Create account</HeaderLink>
      </AppHeader>
      <Outlet />
    </div>
  );
}
