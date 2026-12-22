import {
  apiRequest,
  csrfHeaders,
  LATE_ANSWER_LIMIT_MS,
  shareAccessToken,
  type TokenResponse,
} from '@/services/api';

import type {
  CurrentUser,
  LoginCredentials,
  RegisteredAccount,
  RegistrationDetails,
} from './types';

/**
 * Signs in and keeps the access token in memory; the refresh cookie is set
 * by the server. The token is also handed to the app's other tabs, which
 * share the new session's cookies.
 */
export async function login(credentials: LoginCredentials): Promise<void> {
  const tokens = await apiRequest<TokenResponse>('/auth/login', {
    method: 'POST',
    body: credentials,
    auth: false,
  });
  shareAccessToken(tokens.access_token);
}

/** Creates an account. It must verify its email before it can sign in. */
export function register(details: RegistrationDetails): Promise<RegisteredAccount> {
  return apiRequest<RegisteredAccount>('/auth/register', {
    method: 'POST',
    body: details,
    auth: false,
  });
}

/** Confirms the address with the token of the emailed link. */
export function verifyEmail(token: string): Promise<void> {
  return apiRequest<void>('/auth/verify-email', {
    method: 'POST',
    body: { token },
    auth: false,
  });
}

export function resendVerification(email: string): Promise<void> {
  return apiRequest<void>('/auth/resend-verification', {
    method: 'POST',
    body: { email },
    auth: false,
  });
}

/** Emails a link to set a new password, if the address has an account. */
export function requestPasswordReset(email: string): Promise<void> {
  return apiRequest<void>('/auth/password/forgot', {
    method: 'POST',
    body: { email },
    auth: false,
  });
}

/**
 * Sets a new password with the emailed token and ends the account's sessions.
 * Given a long time, because a late success still ends them: see withDeadline.
 */
export function resetPassword(token: string, newPassword: string): Promise<void> {
  return apiRequest<void>('/auth/password/reset', {
    method: 'POST',
    body: { token, new_password: newPassword },
    auth: false,
    timeout: LATE_ANSWER_LIMIT_MS,
  });
}

/**
 * Revokes the refresh session and clears its cookies. As with logoutAll, the
 * caller clears the in-memory token.
 */
export function logout(options: { signal?: AbortSignal } = {}): Promise<void> {
  return apiRequest<void>('/auth/logout', {
    method: 'POST',
    auth: false,
    headers: csrfHeaders(),
    signal: options.signal,
  });
}

/**
 * Revokes every session of the signed-in user, this one included. The
 * caller clears the in-memory token, which may belong to a newer session by
 * the time the server answers. Given a long time, because a late success still
 * ends the sessions.
 */
export function logoutAll(): Promise<void> {
  return apiRequest<void>('/auth/logout-all', {
    method: 'POST',
    csrf: true,
    timeout: LATE_ANSWER_LIMIT_MS,
  });
}

export function fetchCurrentUser(): Promise<CurrentUser> {
  return apiRequest<CurrentUser>('/users/me');
}
