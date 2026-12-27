import { create } from 'zustand';

import {
  ApiError,
  clearAccessToken,
  getAccessToken,
  isUnconfirmed,
  readCsrfToken,
  refreshAccessToken,
  shareAccessToken,
  type TokenResponse,
  withDeadline,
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

/** Why the session could not be checked: no answer, too many requests, or an error. */
export type SessionProblem = 'unreachable' | 'busy' | 'failed';

interface AuthState {
  status: AuthStatus;
  /** Set together with the status `error`. */
  problem: SessionProblem | null;
  user: CurrentUser | null;
  signOutReason: SignOutReason | null;
  /** Restores the session from the refresh cookie. Safe to call repeatedly. */
  initialize: () => Promise<void>;
  /** Signs in; throws ApiError so the form can show what went wrong. */
  login: (credentials: LoginCredentials) => Promise<CurrentUser>;
  /** Signs in with whatever request opens a session, in the same way as `login`. */
  openSession: (request: () => Promise<TokenResponse>) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  /**
   * Signs out on every device; throws ApiError and stays signed in on
   * failure. If the server confirms only after the wait, signs out then.
   */
  logoutAll: () => Promise<void>;
  /**
   * Asks the server whether the session still exists, after something that
   * may have ended it, and signs out with `reason` if not. Keeps the session
   * when the server cannot tell.
   */
  checkSession: (reason: SignOutReason) => Promise<void>;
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
 * Ends the session whose sign-out has not reached the server, or fails. Needed before
 * the user leaves for Google: on the way back, the app would end the new one instead.
 */
export async function finishPendingLogout(): Promise<void> {
  if (!hasPendingLogout()) return;
  // The cookies are gone, and the session with them: the server would refuse for good.
  const hasSession = readCsrfToken() !== null;
  if (hasSession && !(await revokeSession()))
    throw new Error('The earlier session could not be ended.');
  setPendingLogout(false);
}

/** The server rejected the credentials, as opposed to failing to answer. */
function isAuthRejection(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

function sessionProblem(error: unknown): SessionProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.isNetworkError) return 'unreachable';
  return error.status === 429 ? 'busy' : 'failed';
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
  problem: null,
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
        // A retry may already hold the token, if the answer came after the
        // wait. If it has expired, loading the user refreshes it.
        const held = get().status === 'error' ? getAccessToken() : null;
        const token = held ?? (await refreshAccessToken());
        if (!isCurrent()) return;
        if (!token) {
          set(anonymous);
          return;
        }
        const user = await authApi.fetchCurrentUser();
        if (isCurrent()) set({ status: 'authenticated', user, signOutReason: null });
      } catch (error) {
        if (!isCurrent()) return;
        // The session was not refused, so its token is kept: clearing it would
        // also drop the answer of a refresh that is still under way.
        set({ status: 'error', problem: sessionProblem(error), user: null });
      }
    })();
    initializing = run;
    void run.finally(() => {
      if (initializing === run) initializing = null;
    });
    return run;
  },

  login: (credentials) => get().openSession(() => authApi.login(credentials)),

  openSession: async (request) => {
    const csrfBefore = readCsrfToken();
    let tokens: TokenResponse;
    try {
      tokens = await request();
    } catch (error) {
      // Cookies arrive before the body. If the answer broke off in between,
      // this browser holds a new session: show it now rather than on the
      // next reload. Another tab may have opened it, for another account, so
      // this sign-in is still not reported as a success.
      const csrf = readCsrfToken();
      if (isUnconfirmed(error) && csrf !== null && csrf !== csrfBefore) {
        setPendingLogout(false);
        await get().initialize();
      }
      throw error;
    }
    // The new session replaced the cookies an unfinished sign-out was for.
    setPendingLogout(false);
    // Meanwhile this tab may have followed a sign-in of another tab. Leave
    // that account first, so its data is dropped.
    if (get().status === 'authenticated') get().endSession('other-tab');
    // The app's other tabs get the token too: they share the new cookies.
    shareAccessToken(tokens.access_token);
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
        set({ status: 'error', problem: sessionProblem(error), user: null });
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
    const isCurrent = () => started === generation;
    const request = authApi.logoutAll();
    try {
      await withDeadline(request, LOGOUT_TIMEOUT_MS);
    } catch (error) {
      if (isUnconfirmed(error)) {
        // The server may still do it, or have done it: follow up, unless
        // the session has ended by then.
        void request.then(
          () => {
            if (isCurrent()) get().endSession('logout-all');
          },
          () => {
            if (isCurrent()) void get().checkSession('logout-all');
          },
        );
      }
      throw error;
    }
    if (!isCurrent()) {
      // The session ended meanwhile; a newer one must keep its token.
      throw new ApiError(401, 'session_ended', 'The session ended during sign-out.');
    }
    get().endSession('logout-all');
  },

  checkSession: async (reason) => {
    if (get().status !== 'authenticated') return;
    const started = generation;
    let token: string | null;
    try {
      token = await refreshAccessToken();
    } catch {
      return;
    }
    if (token === null && started === generation) get().endSession(reason);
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
