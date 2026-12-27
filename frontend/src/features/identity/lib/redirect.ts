/** Router state carried to the sign-in page by the auth guard. */
export interface LoginLocationState {
  /** Where to return after signing in. */
  from?: string;
}

/** A path of this app. Browsers read "//" and "/\\" as the start of another site. */
const OWN_PATH = /^\/(?![/\\])[^\\\s]*$/;

/**
 * The in-app path to return to after signing in. The router keeps it, or the address
 * does after a visit to Google, where anyone can have written it: only paths of this
 * app are followed, so a crafted link can never send the user to another site.
 */
export function pathAfterSignIn(
  { state, search }: { state: unknown; search: string },
  fallback = '/',
): string {
  const from =
    (state as LoginLocationState | null)?.from ?? new URLSearchParams(search).get('from');
  if (typeof from !== 'string' || !OWN_PATH.test(from)) return fallback;
  if (from.startsWith('/login') || from.startsWith('/register')) {
    return fallback;
  }
  return from;
}
