import { describe, expect, it } from 'vitest';

import { formatClock, formatRecentDateTime, formatRecentDay } from './formatDate';

// Without a zone it is a local time, so the test passes in every time zone.
const MORNING = '2026-11-11T09:05:59';

describe('formatRecentDateTime', () => {
  it('leaves out the current year only', () => {
    expect(formatRecentDateTime(MORNING, new Date('2026-12-31T23:00:00'))).toBe('11 Nov · 09:05');
    expect(formatRecentDateTime(MORNING, new Date('2027-01-01T01:00:00'))).toBe(
      '11 Nov 2026 · 09:05',
    );
  });
});

describe('formatRecentDay and formatClock', () => {
  it('give the two halves on their own', () => {
    expect(formatRecentDay(MORNING, new Date('2026-12-31T23:00:00'))).toBe('11 Nov');
    expect(formatRecentDay(MORNING, new Date('2027-01-01T01:00:00'))).toBe('11 Nov 2026');
    expect(formatClock(MORNING)).toBe('09:05');
  });
});
