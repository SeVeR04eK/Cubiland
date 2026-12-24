const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const DAY_AND_YEAR = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** "11 Nov 2026 · 10:42", in the user's time zone. */
export function formatDateTime(iso: string, separator = ' · '): string {
  const date = new Date(iso);
  return `${DAY_AND_YEAR.format(date)}${separator}${TIME.format(date)}`;
}

/** The same without the year, unless it is another year than the current one. */
export function formatRecentDateTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (date.getFullYear() !== now.getFullYear()) return formatDateTime(iso);
  return `${DAY.format(date)} · ${TIME.format(date)}`;
}

const LONG_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });
const LONG_DAY_AND_YEAR = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** The day of a solve within a sentence: "today", "yesterday" or "20 December". */
export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return 'today';
  if (date.toDateString() === yesterday.toDateString()) return 'yesterday';
  const isThisYear = date.getFullYear() === now.getFullYear();
  return (isThisYear ? LONG_DAY : LONG_DAY_AND_YEAR).format(date);
}

/** The same with the time for the last two days: "today at 19:21", "on 20 December". */
export function formatDayAndTime(iso: string, now = new Date()): string {
  const day = formatDay(iso, now);
  const isRecent = day === 'today' || day === 'yesterday';
  return isRecent ? `${day} at ${TIME.format(new Date(iso))}` : `on ${day}`;
}
