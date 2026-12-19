/** Sets or clears the CSRF cookie that marks a refresh session in tests. */
export function setCsrfCookie(value: string | null): void {
  document.cookie =
    value === null
      ? 'cubiland_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
      : `cubiland_csrf=${value}; path=/`;
}
