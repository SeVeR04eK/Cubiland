import { onAccountChange, onSessionExpired, startTokenSharing } from '@/services/api';

import { useAuthStore } from './authStore';

type SessionMessage = { type: 'login'; userId: string } | { type: 'logout' };

const CHANNEL_NAME = 'cubiland-auth';

/**
 * Moves this tab to the account the shared session belongs to now. The
 * previous account is left first, so its data is dropped.
 */
function switchAccount(): void {
  useAuthStore.getState().endSession('other-tab');
  void useAuthStore.getState().initialize();
}

/**
 * Keeps the auth store in step with the session:
 * - a request whose session cannot be refreshed signs this tab out
 * - an access token of another account moves this tab to that account at
 *   once, so nothing is shown or saved for the wrong one
 * - signing in or out in one tab is mirrored in the app's other tabs, so a
 *   tab never keeps showing private data after the session ended elsewhere
 * - access tokens are shared between tabs, which all use one refresh session
 *
 * Returns a cleanup function.
 */
export function startSessionSync(): () => void {
  const channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

  const stopTokenSharing = startTokenSharing();
  const stopExpiry = onSessionExpired(() => {
    useAuthStore.getState().endSession('expired');
  });

  const stopAccountChange = onAccountChange(switchAccount);

  // Broadcast this tab's own sign-ins and sign-outs.
  const stopBroadcast = useAuthStore.subscribe((state, previous) => {
    if (!channel || state.status === previous.status) return;
    if (state.status === 'authenticated' && previous.status === 'anonymous' && state.user) {
      channel.postMessage({ type: 'login', userId: state.user.id } satisfies SessionMessage);
    } else if (
      state.status === 'anonymous' &&
      previous.status === 'authenticated' &&
      (state.signOutReason === 'logout' ||
        state.signOutReason === 'logout-all' ||
        state.signOutReason === 'logout-pending')
    ) {
      channel.postMessage({ type: 'logout' } satisfies SessionMessage);
    }
  });

  if (channel) {
    channel.onmessage = (event: MessageEvent<SessionMessage>) => {
      const store = useAuthStore.getState();
      if (event.data.type === 'logout') {
        store.endSession('other-tab');
        return;
      }
      if (store.status === 'authenticated') {
        if (store.user?.id === event.data.userId) return;
        // Another account signed in and replaced the shared cookies.
        switchAccount();
        return;
      }
      // The other tab's sign-in set the shared refresh cookie.
      void store.initialize();
    };
  }

  return () => {
    stopTokenSharing();
    stopExpiry();
    stopAccountChange();
    stopBroadcast();
    channel?.close();
  };
}
