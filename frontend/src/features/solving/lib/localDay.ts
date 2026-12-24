/**
 * The first and the last millisecond of the user's day. The last one comes from
 * the next midnight, because a day with a clock change does not have 24 hours.
 */
export function localDay(now = new Date()): { from: string; to: string } {
  const midnight = (days: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return {
    from: midnight(0).toISOString(),
    to: new Date(midnight(1).getTime() - 1).toISOString(),
  };
}
