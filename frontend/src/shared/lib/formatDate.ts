import { LOCALE } from '@/shared/i18n';
import { ph, t } from '@lingui/core/macro';

const DAY = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const DAY_AND_YEAR = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const TIME = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });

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

const LONG_DAY = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long' });
const LONG_DAY_AND_YEAR = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** "7 December" in the user's time zone, with the year when it is not the current one. */
export function formatLongDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return (date.getFullYear() === now.getFullYear() ? LONG_DAY : LONG_DAY_AND_YEAR).format(date);
}

/** "7 December 2026" in the user's time zone. */
export function formatFullDay(iso: string): string {
  return LONG_DAY_AND_YEAR.format(new Date(iso));
}

const MONTHS = {
  long: new Intl.DateTimeFormat(LOCALE, { month: 'long' }),
  short: new Intl.DateTimeFormat(LOCALE, { month: 'short' }),
};

/** "December" or "Dec" for "2026-12", with the year when it is not the current one. */
export function formatMonth(
  month: string,
  length: keyof typeof MONTHS = 'long',
  now = new Date(),
): string {
  const [year = 0, number = 1] = month.split('-').map(Number);
  const name = MONTHS[length].format(new Date(year, number - 1));
  return year === now.getFullYear() ? name : `${name} ${year}`;
}

export function isToday(iso: string, now = new Date()): boolean {
  return new Date(iso).toDateString() === now.toDateString();
}

const isYesterday = (iso: string, now: Date) =>
  isToday(iso, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

/** The day within a sentence: "today", "yesterday" or "20 December". */
export function formatDay(iso: string, now = new Date()): string {
  if (isToday(iso, now)) return t`today`;
  return isYesterday(iso, now) ? t`yesterday` : formatLongDay(iso, now);
}

/** The same with the time for the last two days: "today at 19:21", "on 20 December". */
export function formatDayAndTime(iso: string, now = new Date()): string {
  const time = formatClock(iso);
  if (isToday(iso, now)) return t`today at ${time}`;
  if (isYesterday(iso, now)) return t`yesterday at ${time}`;
  return t`on ${ph({ day: formatLongDay(iso, now) })}`;
}
