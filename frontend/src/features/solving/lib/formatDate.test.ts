import { describe, expect, it } from 'vitest';

import { formatDateTime, formatRecentDateTime } from './formatDate';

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
