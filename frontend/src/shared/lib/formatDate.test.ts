import { describe, expect, it } from 'vitest';

import { formatRecentDateTime } from './formatDate';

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
