/**
 * The IANA name of the user's time zone, for the API, which cannot know when a day
 * or a month begins for the user. A browser that does not know it says "Etc/Unknown".
 */
export function localTimeZone(): string {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return timeZone && timeZone !== 'Etc/Unknown' ? timeZone : 'UTC';
}
