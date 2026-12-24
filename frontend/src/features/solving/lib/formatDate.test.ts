import { describe, expect, it } from 'vitest';

import { formatDateTime, formatDay, formatDayAndTime, formatRecentDateTime } from './formatDate';

// Without a zone it is a local time, so the tests pass in every time zone.
const MORNING = '2026-11-11T09:05:59';

describe('formatDateTime', () => {
  it('shows the day, the year and the time', () => {
    expect(formatDateTime(MORNING)).toBe('11 Nov 2026 · 09:05');
    expect(formatDateTime('2026-11-02T00:30:00', ', ')).toBe('2 Nov 2026, 00:30');
  });
});

describe('formatRecentDateTime', () => {
  it('leaves out the current year only', () => {
    expect(formatRecentDateTime(MORNING, new Date('2026-12-31T23:00:00'))).toBe('11 Nov · 09:05');
    expect(formatRecentDateTime(MORNING, new Date('2027-01-01T01:00:00'))).toBe(
      '11 Nov 2026 · 09:05',
    );
  });
});

describe('formatDay and formatDayAndTime', () => {
  it.each([
    ['2026-11-11T00:00:00', 'today', 'today at 00:00'],
    ['2026-11-10T23:59:00', 'yesterday', 'yesterday at 23:59'],
    ['2026-11-09T09:05:00', '9 November', 'on 9 November'],
    ['2025-12-31T09:05:00', '31 December 2025', 'on 31 December 2025'],
  ])('name the day of %s as "%s" and "%s"', (iso, day, dayAndTime) => {
    const now = new Date('2026-11-11T00:30:00');

    expect(formatDay(iso, now)).toBe(day);
    expect(formatDayAndTime(iso, now)).toBe(dayAndTime);
  });

  it('know yesterday on the first day of a year', () => {
    expect(formatDay('2026-12-31T22:00:00', new Date('2027-01-01T10:00:00'))).toBe('yesterday');
  });
});
