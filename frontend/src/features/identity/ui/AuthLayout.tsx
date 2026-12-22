import { Outlet, useLocation } from 'react-router';

import { AppHeader, HeaderLink } from '@/shared/ui';

import type { LoginLocationState } from '../lib/redirect';
import styles from './AuthLayout.module.css';

/**
 * Frame of the signed-out screens: the global header with one link. The
 * sign-in and registration screens offer Cancel on wide screens and link to
 * each other on mobile, as the two sets of frames do.
 */
export function AuthLayout() {
  const { pathname, state } = useLocation();
  // Keep the page the guard saved, so signing in from the header link still
  // returns there.
  const from = (state as LoginLocationState | null)?.from;
  const loginState: LoginLocationState | undefined = from ? { from } : undefined;

  const signInLink = (
    <HeaderLink to="/login" state={loginState}>
      Sign in
    </HeaderLink>
  );

  return (
    <div className={styles.layout}>
      <AppHeader>
        {pathname === '/check-email' ? (
          signInLink
        ) : (
          <>
            <span className={styles.wideOnly}>
              <HeaderLink to="/">Cancel</HeaderLink>
            </span>
            <span className={styles.mobileOnly}>
              {pathname === '/login' ? (
                <HeaderLink to="/register" state={loginState}>
                  Create account
                </HeaderLink>
              ) : (
                signInLink
              )}
            </span>
          </>
        )}
      </AppHeader>
      <Outlet />
    </div>
  );
}
