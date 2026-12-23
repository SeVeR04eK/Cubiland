const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const DAY_AND_YEAR = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** "11 Nov" in the user's time zone, with the year when it is not the current one. */
export function formatRecentDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return (date.getFullYear() === now.getFullYear() ? DAY : DAY_AND_YEAR).format(date);
}

/** "10:42" in the user's time zone. */
export function formatClock(iso: string): string {
  return TIME.format(new Date(iso));
}

/** "11 Nov · 10:42" in the user's time zone, with the year when it is not the current one. */
export function formatRecentDateTime(iso: string, now = new Date()): string {
  return `${formatRecentDay(iso, now)} · ${formatClock(iso)}`;
}
