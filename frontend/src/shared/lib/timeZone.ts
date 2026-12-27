/**
 * The IANA name of the user's time zone, for the API, which cannot know when a day
 * or a month begins for the user. A browser that does not know it says "Etc/Unknown".
 */
export function localTimeZone(): string {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return timeZone && timeZone !== 'Etc/Unknown' ? timeZone : 'UTC';
}

/** Whether the clocks of two time zones show the same now, as those of renamed zones do. */
export function isSameClock(one: string, other: string): boolean {
  if (one === other) return true;
  const now = new Date();
  try {
    return (
      now.toLocaleString('en', { timeZone: one }) === now.toLocaleString('en', { timeZone: other })
    );
  } catch {
    // The server can know a zone that this browser does not.
    return false;
  }
}
