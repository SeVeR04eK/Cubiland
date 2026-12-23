import { useState } from 'react';
import { useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { TimerPreferences } from '@/features/settings';
import { ApiError } from '@/services/api';
import { Button, ButtonLink, Card, Dialog, WorkspacePage } from '@/shared/ui';

import styles from './Profile.module.css';

/** The timer's preferences and the access to the account. */
export function SettingsPage() {
  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);
  const logoutAll = useAuthStore((state) => state.logoutAll);
  const [signingOut, setSigningOut] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [endingAll, setEndingAll] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function handleSignOut() {
    setSigningOut(true);
    // logout() never throws: the local session ends even if the request fails.
    await logout();
    // Another session began here while the server was answering.
    if (useAuthStore.getState().status === 'authenticated') return;
    await navigate('/login', { replace: true });
  }

  function closeDialog() {
    // The request cannot be taken back once it is sent.
    if (endingAll) return;
    setConfirming(false);
    setFailure(null);
  }

  async function handleSignOutAll() {
    setFailure(null);
    setEndingAll(true);
    try {
      await logoutAll();
      await navigate('/login', { replace: true });
    } catch (error) {
      setEndingAll(false);
      // Without an answer, the server may still have ended the sessions.
      setFailure(
        error instanceof ApiError && error.isNetworkError
          ? 'The server did not confirm the sign-out. Try again in a moment.'
          : 'You could not be signed out. Try again in a moment.',
      );
    }
  }

  return (
    <WorkspacePage title="Settings" subtitle="Manage your preferences.">
      <TimerPreferences />
      <Card as="section" className={styles.settings}>
        <div className={styles.row}>
          <div className={styles.rowText}>
            <h2>Privacy and account</h2>
            <p>Manage your profile and account access.</p>
          </div>
          <ButtonLink to="/account" kind="secondary" className={styles.rowAction}>
            Account details
          </ButtonLink>
        </div>
        <div className={styles.row}>
          <div className={styles.rowText}>
            <h3>This device</h3>
            <p>End your session in this browser.</p>
          </div>
          <Button
            kind="secondary"
            className={styles.rowAction}
            loading={signingOut}
            loadingLabel="Signing out…"
            onClick={handleSignOut}
          >
            Sign out
          </Button>
        </div>
        <div className={styles.row}>
          <div className={styles.rowText}>
            <h3>All devices</h3>
            <p>End every session, for example after losing a phone.</p>
          </div>
          <Button kind="secondary" className={styles.rowAction} onClick={() => setConfirming(true)}>
            Sign out on all devices
          </Button>
        </div>
      </Card>

      <Dialog
        open={confirming}
        onClose={closeDialog}
        title="Sign out on all devices?"
        description="This ends your session on every device, including this one. You will need to sign in again."
        status={failure ? { tone: 'error', message: failure } : undefined}
        actions={
          <>
            <Button kind="secondary" disabled={endingAll} onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              kind="destructive"
              loading={endingAll}
              loadingLabel="Signing out…"
              onClick={handleSignOutAll}
            >
              Sign out on all devices
            </Button>
          </>
        }
      />
    </WorkspacePage>
  );
}
