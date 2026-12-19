import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { AppHeader, HeaderButton } from '@/shared/ui';

import styles from './AppLayout.module.css';

/** Frame of the signed-in app: the global header with sign-out. */
export function AppLayout() {
  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    // logout() never throws: the local session ends even if the request fails.
    await logout();
    await navigate('/login', { replace: true });
  }

  return (
    <div className={styles.layout}>
      <AppHeader>
        <HeaderButton
          disabled={signingOut}
          aria-busy={signingOut || undefined}
          onClick={handleSignOut}
        >
          {signingOut ? 'Signing out…' : 'Sign out'}
        </HeaderButton>
      </AppHeader>
      <div className={styles.content}>
        <Outlet />
      </div>
    </div>
  );
}
