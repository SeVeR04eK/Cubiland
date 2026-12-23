const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const DAY_AND_YEAR = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** "11 Nov · 10:42" in the user's time zone, with the year when it is not the current one. */
export function formatRecentDateTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const day = date.getFullYear() === now.getFullYear() ? DAY : DAY_AND_YEAR;
  return `${day.format(date)} · ${TIME.format(date)}`;
}
