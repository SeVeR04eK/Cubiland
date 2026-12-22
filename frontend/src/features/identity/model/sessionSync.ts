import { onSessionExpired, startTokenSharing } from '@/services/api';

import { useAuthStore } from './authStore';

type SessionMessage = { type: 'login'; userId: string } | { type: 'logout' };

const CHANNEL_NAME = 'cubiland-auth';

/**
 * Keeps the auth store in step with the session:
 * - a request whose session cannot be refreshed signs this tab out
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
        // Another account signed in and replaced the shared cookies. Leave
        // the previous account first, so its data is dropped, then load
        // the new one.
        store.endSession('other-tab');
      }
      // The other tab's sign-in set the shared refresh cookie.
      void useAuthStore.getState().initialize();
    };
  }

  return () => {
    stopTokenSharing();
    stopExpiry();
    stopBroadcast();
    channel?.close();
  };
}
