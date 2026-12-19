import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { Button } from '@/shared/ui';

import styles from './AppLayout.module.css';

/** Frame of the signed-in app: header with the brand, the user and sign-out. */
export function AppLayout() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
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
      <header className={styles.header}>
        <Link to="/" className={styles.brand}>
          Cubiland
        </Link>
        <div className={styles.account}>
          {user && (
            <p className={styles.user}>
              <span className={styles.displayName}>{user.display_name}</span>
              <span className={styles.username}>@{user.username}</span>
            </p>
          )}
          <Button
            kind="secondary"
            icon={<LogOut size={20} />}
            loading={signingOut}
            loadingLabel="Signing out…"
            onClick={handleSignOut}
          >
            Sign out
          </Button>
        </div>
      </header>
      <div className={styles.content}>
        <Outlet />
      </div>
    </div>
  );
}
