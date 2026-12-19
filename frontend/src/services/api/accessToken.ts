// The access token lives only in this module's memory, never in
// localStorage, sessionStorage or a cookie, so injected script cannot read it
// from storage and it disappears when the tab closes. A reload gets a new one
// from the refresh cookie instead.
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}
