import {
  apiRequest,
  clearAccessToken,
  csrfHeaders,
  setAccessToken,
  type TokenResponse,
} from '@/services/api';

import type {
  CurrentUser,
  LoginCredentials,
  RegisteredAccount,
  RegistrationDetails,
} from './types';

/** Signs in and keeps the access token in memory; the refresh cookie is set by the server. */
export async function login(credentials: LoginCredentials): Promise<void> {
  const tokens = await apiRequest<TokenResponse>('/auth/login', {
    method: 'POST',
    body: credentials,
    auth: false,
  });
  setAccessToken(tokens.access_token);
}

/** Creates an account. It must verify its email before it can sign in. */
export function register(details: RegistrationDetails): Promise<RegisteredAccount> {
  return apiRequest<RegisteredAccount>('/auth/register', {
    method: 'POST',
    body: details,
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

/**
 * Revokes the refresh session and clears its cookies. The in-memory token
 * is cleared even if the request fails, so the tab is signed out either way.
 */
export async function logout(): Promise<void> {
  try {
    await apiRequest<void>('/auth/logout', {
      method: 'POST',
      auth: false,
      headers: csrfHeaders(),
    });
  } finally {
    clearAccessToken();
  }
}

export function fetchCurrentUser(): Promise<CurrentUser> {
  return apiRequest<CurrentUser>('/users/me');
}
