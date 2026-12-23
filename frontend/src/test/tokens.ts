/** An access token that names its user, as the API's tokens do. */
export function accessTokenFor(userId: string): string {
  return `header.${btoa(JSON.stringify({ sub: userId }))}.signature`;
}
