import { useState } from 'react';
import { useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { ApiError } from '@/services/api';
import { Button, Dialog } from '@/shared/ui';

import styles from './AccountPage.module.css';

/** Ends the session of this browser, or every one. */
export function SigningOut() {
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
    <section aria-labelledby="signing-out">
      <h2 id="signing-out" className={styles.signOutHeading}>
        Signing out
      </h2>
      <p className={styles.explanation}>
        Signing out everywhere ends every open session, also on devices you no longer use.
      </p>
      <div className={styles.actions}>
        <Button
          kind="secondary"
          size="small"
          loading={signingOut}
          loadingLabel="Signing out"
          onClick={handleSignOut}
        >
          Sign out
        </Button>
        <Button kind="secondary" size="small" onClick={() => setConfirming(true)}>
          Sign out everywhere
        </Button>
      </div>

      <Dialog
        open={confirming}
        onClose={closeDialog}
        closeButton={false}
        title="Sign out on every device?"
        description="You sign in again on each device you use. Your solves and lessons stay."
        status={failure ? { tone: 'error', message: failure } : undefined}
        actions={
          <>
            <Button
              size="small"
              loading={endingAll}
              loadingLabel="Signing out"
              onClick={handleSignOutAll}
            >
              Sign out everywhere
            </Button>
            <Button kind="secondary" size="small" disabled={endingAll} onClick={closeDialog}>
              Cancel
            </Button>
          </>
        }
      />
    </section>
  );
}
