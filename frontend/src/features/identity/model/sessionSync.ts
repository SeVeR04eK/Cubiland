import { onSessionExpired } from '@/services/api';

import { useAuthStore } from './authStore';

type SessionMessage = { type: 'login' } | { type: 'logout' };

const CHANNEL_NAME = 'cubiland-auth';

/**
 * Keeps the auth store in step with the session:
 * - a request whose session cannot be refreshed signs this tab out
 * - signing in or out in one tab is mirrored in the app's other tabs, so a
 *   tab never keeps showing private data after the session ended elsewhere
 *
 * Returns a cleanup function.
 */
export function startSessionSync(): () => void {
  const channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

  const stopExpiry = onSessionExpired(() => {
    useAuthStore.getState().endSession('expired');
  });

  // Broadcast this tab's own sign-ins and sign-outs.
  const stopBroadcast = useAuthStore.subscribe((state, previous) => {
    if (!channel || state.status === previous.status) return;
    if (state.status === 'authenticated' && previous.status === 'anonymous') {
      channel.postMessage({ type: 'login' } satisfies SessionMessage);
    } else if (
      state.status === 'anonymous' &&
      previous.status === 'authenticated' &&
      state.signOutReason === 'logout'
    ) {
      channel.postMessage({ type: 'logout' } satisfies SessionMessage);
    }
  });

  if (channel) {
    channel.onmessage = (event: MessageEvent<SessionMessage>) => {
      const store = useAuthStore.getState();
      if (event.data.type === 'logout') {
        store.endSession('other-tab');
      } else if (event.data.type === 'login' && store.status !== 'authenticated') {
        // The other tab's sign-in set the shared refresh cookie.
        void store.initialize();
      }
    };
  }

  return () => {
    stopExpiry();
    stopBroadcast();
    channel?.close();
  };
}
