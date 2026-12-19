import { create } from 'zustand';

import { clearAccessToken, refreshAccessToken } from '@/services/api';

import * as authApi from '../api/authApi';
import type { CurrentUser, LoginCredentials } from '../api/types';

/**
 * - `unknown`: the session has not been restored yet
 * - `authenticated` / `anonymous`: whether a user is signed in
 * - `error`: the session could not be checked (the server was unreachable)
 */
export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous' | 'error';

/** Why the user was signed out, so the UI can explain it. */
export type SignOutReason = 'logout' | 'expired' | 'other-tab';

interface AuthState {
  status: AuthStatus;
  user: CurrentUser | null;
  signOutReason: SignOutReason | null;
  /** Restores the session from the refresh cookie. Safe to call repeatedly. */
  initialize: () => Promise<void>;
  /** Signs in; throws ApiError so the form can show what went wrong. */
  login: (credentials: LoginCredentials) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  /** Marks the session as gone without calling the API. */
  endSession: (reason: SignOutReason) => void;
}

const anonymous = { status: 'anonymous', user: null } as const;

let initializing: Promise<void> | null = null;

export const useAuthStore = create<AuthState>()((set, get) => ({
  status: 'unknown',
  user: null,
  signOutReason: null,

  initialize: () => {
    // Shared, so StrictMode's double effects and other callers do not send
    // a second refresh with a token the first one already rotated.
    initializing ??= (async () => {
      try {
        const token = await refreshAccessToken();
        if (!token) {
          set(anonymous);
          return;
        }
        const user = await authApi.fetchCurrentUser();
        set({ status: 'authenticated', user, signOutReason: null });
      } catch {
        clearAccessToken();
        set({ status: 'error', user: null });
      }
    })().finally(() => {
      initializing = null;
    });
    return initializing;
  },

  login: async (credentials) => {
    await authApi.login(credentials);
    try {
      const user = await authApi.fetchCurrentUser();
      set({ status: 'authenticated', user, signOutReason: null });
      return user;
    } catch (error) {
      // Signed in but the profile could not be loaded: do not leave a
      // half-open session behind.
      await authApi.logout().catch(() => undefined);
      throw error;
    }
  },

  logout: async () => {
    if (get().status !== 'authenticated') return;
    try {
      await authApi.logout();
    } catch {
      // The local session ends anyway; the refresh cookie expires on its own.
    }
    set({ ...anonymous, signOutReason: 'logout' });
  },

  endSession: (reason) => {
    clearAccessToken();
    if (get().status === 'authenticated') {
      set({ ...anonymous, signOutReason: reason });
    } else {
      set(anonymous);
    }
  },
}));
