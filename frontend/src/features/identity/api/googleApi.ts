import { queryOptions } from '@tanstack/react-query';

import { apiRequest, type TokenResponse } from '@/services/api';

/**
 * Why the user goes to Google: to sign in or up, to connect the Google account with
 * the one they are signed in to, or to show that it is them in place of a password.
 */
export type GooglePurpose = 'SIGN_IN' | 'CONNECT' | 'CONFIRM';

/** Asks for the page of Google. The browser comes back to `returnTo`. */
export function startGoogle(purpose: GooglePurpose, returnTo: string): Promise<{ url: string }> {
  return apiRequest<{ url: string }>('/auth/google/start', {
    method: 'POST',
    body: { purpose, return_to: returnTo },
    auth: false,
  });
}

/** The Google account with which the user has just come back. Gone after ten minutes. */
export const googleIdentityQuery = () =>
  queryOptions({
    queryKey: ['google-identity'],
    queryFn: ({ signal }) =>
      apiRequest<{ email: string }>('/auth/google/identity', { signal, auth: false }),
    // The next time, it can be another one.
    gcTime: 0,
    retry: false,
  });

/** Creates an account for that Google account and signs in. */
export function registerWithGoogle(username: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>('/auth/google/register', {
    method: 'POST',
    body: { username },
    auth: false,
  });
}

export function connectGoogle(password: string): Promise<void> {
  return apiRequest<void>('/auth/google/connect', { method: 'POST', body: { password } });
}

export function disconnectGoogle(password: string): Promise<void> {
  return apiRequest<void>('/auth/google/disconnect', { method: 'POST', body: { password } });
}
