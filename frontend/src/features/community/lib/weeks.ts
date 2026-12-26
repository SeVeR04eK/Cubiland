import { formatLongDay } from '@/shared/lib/formatDate';

/** The Monday so many weeks later, as "2026-12-21". */
export function weekAfter(week: string, count: number): string {
  const day = new Date(`${week}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 7 * count);
  return day.toISOString().slice(0, 10);
}

/** "21 December". A date without a time is the same day everywhere. */
export const formatWeek = (week: string) => formatLongDay(`${week}T12:00:00`);
