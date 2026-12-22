import { create } from 'zustand';

import {
  ApiError,
  clearAccessToken,
  NETWORK_ERROR_STATUS,
  refreshAccessToken,
} from '@/services/api';

import * as authApi from '../api/authApi';
import type { CurrentUser, LoginCredentials } from '../api/types';

/**
 * - `unknown`: the session has not been restored yet
 * - `authenticated` / `anonymous`: whether a user is signed in
 * - `error`: the session could not be checked (the server was unreachable)
 */
export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous' | 'error';

/**
 * Why the user was signed out, so the UI can explain it. `logout-pending`:
 * signed out here, but the server could not be told yet.
 */
export type SignOutReason = 'logout' | 'logout-all' | 'logout-pending' | 'expired' | 'other-tab';

interface AuthState {
  status: AuthStatus;
  user: CurrentUser | null;
  signOutReason: SignOutReason | null;
  /** Restores the session from the refresh cookie. Safe to call repeatedly. */
  initialize: () => Promise<void>;
  /** Signs in; throws ApiError so the form can show what went wrong. */
  login: (credentials: LoginCredentials) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  /** Signs out on every device; throws ApiError and stays signed in on failure. */
  logoutAll: () => Promise<void>;
  /** Shows a changed profile across the app. */
  updateUser: (user: CurrentUser) => void;
  /** Marks the session as gone without calling the API. */
  endSession: (reason: SignOutReason) => void;
}

/** How long signing out, here or on every device, waits for the server. */
export const LOGOUT_TIMEOUT_MS = 10_000;

/**
 * Set while a sign-out has not reached the server. Its refresh cookie may
 * still be valid, and restoring from it would sign the next person using
 * this browser into the account. Stored in localStorage, so it survives a
 * reload and covers every tab; it holds no secret.
 */
export const PENDING_LOGOUT_KEY = 'cubiland-pending-logout';

function hasPendingLogout(): boolean {
  try {
    return localStorage.getItem(PENDING_LOGOUT_KEY) !== null;
  } catch {
    return false;
  }
}

function setPendingLogout(pending: boolean): void {
  try {
    if (pending) localStorage.setItem(PENDING_LOGOUT_KEY, '1');
    else localStorage.removeItem(PENDING_LOGOUT_KEY);
  } catch {
    // Storage blocked: the sign-out still ends the session in this tab.
  }
}

/** Revokes the refresh session; resolves to whether the server confirmed it. */
async function revokeSession(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOGOUT_TIMEOUT_MS);
  try {
    await authApi.logout({ signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Revokes every session, giving up after the timeout. Raced rather than only
 * aborted, because the signal does not reach a token refresh on the way.
 */
async function revokeAllSessions(): Promise<void> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new ApiError(NETWORK_ERROR_STATUS, 'TIMEOUT', 'The server did not answer in time.'));
      controller.abort();
    }, LOGOUT_TIMEOUT_MS);
  });
  try {
    await Promise.race([authApi.logoutAll({ signal: controller.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The server rejected the credentials, as opposed to failing to answer. */
function isAuthRejection(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

const anonymous = { status: 'anonymous', user: null } as const;

let initializing: Promise<void> | null = null;
/**
 * Bumped whenever the session ends. A sign-in or restore started under an
 * older generation drops its result: a profile response that arrives after
 * another tab signed out must not sign this tab back in.
 */
let generation = 0;

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: 'unknown',
  user: null,
  signOutReason: null,

  initialize: () => {
    // Shared, so StrictMode's double effects and other callers do not send
    // a second refresh with a token the first one already rotated.
    if (initializing) return initializing;
    const started = generation;
    const isCurrent = () => started === generation;

    const run = (async () => {
      if (hasPendingLogout()) {
        // Finish the earlier sign-out instead of restoring its session.
        if (await revokeSession()) setPendingLogout(false);
        if (isCurrent()) {
          clearAccessToken();
          set(anonymous);
        }
        return;
      }
      try {
        const token = await refreshAccessToken();
        if (!isCurrent()) return;
        if (!token) {
          set(anonymous);
          return;
        }
        const user = await authApi.fetchCurrentUser();
        if (isCurrent()) set({ status: 'authenticated', user, signOutReason: null });
      } catch {
        if (!isCurrent()) return;
        clearAccessToken();
        set({ status: 'error', user: null });
      }
    })();
    initializing = run;
    void run.finally(() => {
      if (initializing === run) initializing = null;
    });
    return run;
  },

  login: async (credentials) => {
    await authApi.login(credentials);
    // The new session replaced the cookies an unfinished sign-out was for.
    setPendingLogout(false);
    const started = generation;
    try {
      const user = await authApi.fetchCurrentUser();
      if (started !== generation) {
        // Another tab signed out meanwhile, revoking this new session.
        throw new ApiError(401, 'session_ended', 'The session ended during sign-in.');
      }
      set({ status: 'authenticated', user, signOutReason: null });
      return user;
    } catch (error) {
      if (isAuthRejection(error)) {
        // The new session is not usable: do not leave it half open.
        await revokeSession();
        if (started === generation) clearAccessToken();
      } else if (started === generation) {
        // Signed in, but the profile could not be loaded. Keep the session
        // and let the session screen offer a retry instead of asking for
        // the password again.
        set({ status: 'error', user: null });
      }
      throw error;
    }
  },

  logout: async () => {
    if (get().status !== 'authenticated') return;
    generation += 1;
    const started = generation;
    initializing = null;
    const revoked = await revokeSession();
    // The session ended meanwhile; a newer one must not be signed out.
    if (started !== generation) return;
    clearAccessToken();
    // Until the server confirms, block restoring this session on reload.
    setPendingLogout(!revoked);
    set({ ...anonymous, signOutReason: revoked ? 'logout' : 'logout-pending' });
  },

  logoutAll: async () => {
    if (get().status !== 'authenticated') return;
    const started = generation;
    await revokeAllSessions();
    if (started !== generation) {
      // The session ended meanwhile; a newer one must keep its token.
      throw new ApiError(401, 'session_ended', 'The session ended during sign-out.');
    }
    generation += 1;
    initializing = null;
    clearAccessToken();
    set({ ...anonymous, signOutReason: 'logout-all' });
  },

  updateUser: (user) => {
    // A response that arrives after a sign-out must not bring the user back.
    const state = get();
    if (state.status === 'authenticated' && state.user?.id === user.id) set({ user });
  },

  endSession: (reason) => {
    generation += 1;
    initializing = null;
    clearAccessToken();
    if (get().status === 'authenticated') {
      set({ ...anonymous, signOutReason: reason });
    } else {
      set(anonymous);
    }
  },
}));
