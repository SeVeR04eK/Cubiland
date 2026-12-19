/** Router state carried to the sign-in page by the auth guard. */
export interface LoginLocationState {
  /** Where to return after signing in. */
  from?: string;
  /** Prefills the identifier, e.g. after registration. */
  identifier?: string;
}

/**
 * The in-app path to return to after signing in. Accepts only same-app
 * paths, so a crafted state can never send the user to another site.
 */
export function safeRedirectPath(state: unknown, fallback = '/'): string {
  const from = (state as LoginLocationState | null)?.from;
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) {
    return fallback;
  }
  if (from.startsWith('/login') || from.startsWith('/register')) {
    return fallback;
  }
  return from;
}
