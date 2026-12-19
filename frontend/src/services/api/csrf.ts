// Names set by the backend (settings.csrf_cookie_name / csrf_header_name).
export const CSRF_COOKIE_NAME = 'cubiland_csrf';
export const CSRF_HEADER_NAME = 'X-CSRF-Token';

/**
 * Reads the double-submit CSRF cookie. The backend sets it readable by
 * script on every path, next to the HttpOnly refresh cookie, so its presence
 * also tells the app that a refresh session may exist.
 */
export function readCsrfToken(): string | null {
  for (const pair of document.cookie.split(';')) {
    const [rawName, ...rest] = pair.split('=');
    if (rawName?.trim() === CSRF_COOKIE_NAME) {
      const value = rest.join('=').trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

/** Headers for endpoints authenticated by the refresh cookie. */
export function csrfHeaders(): Record<string, string> {
  const token = readCsrfToken();
  return token ? { [CSRF_HEADER_NAME]: token } : {};
}
