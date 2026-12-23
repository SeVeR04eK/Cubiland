import { Outlet, ScrollRestoration, useLocation } from 'react-router';

import { type LoginLocationState, useAuthStore } from '@/features/identity';
import { useFocusMode } from '@/shared/lib/focusMode';
import { AppHeader, HeaderLink } from '@/shared/ui';

import { AppLayout } from './AppLayout';
import { FocusModeLabel } from './FocusModeLabel';
import styles from './PublicLayout.module.css';

/**
 * Frame of the pages that are open to everyone, the courses and the timer: the
 * workspace for a signed-in user, and the signed-out header with a sign-in link
 * for a visitor.
 */
export function PublicLayout() {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');

  return (
    <>
      {signedIn ? <AppLayout /> : <VisitorLayout />}
      {/* The next lesson opens at its top, and Back returns to the same place. */}
      <ScrollRestoration />
    </>
  );
}

function VisitorLayout() {
  const { pathname } = useLocation();
  const loginState: LoginLocationState = { from: pathname };
  const focused = useFocusMode((state) => state.active);

  return (
    <div className={styles.layout}>
      <AppHeader>
        {focused ? (
          <FocusModeLabel />
        ) : (
          <HeaderLink to="/login" state={loginState}>
            Sign in
          </HeaderLink>
        )}
      </AppHeader>
      <div className={styles.content}>
        <Outlet />
      </div>
    </div>
  );
}
