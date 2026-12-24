import { afterEach, describe, expect, it, vi } from 'vitest';

import { localDay } from './localDay';

describe('localDay', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('goes from midnight to the last millisecond in the time zone of the user', () => {
    vi.stubEnv('TZ', 'Europe/Berlin');

    // 00:30 on the 24th in Berlin.
    expect(localDay(new Date('2026-12-23T23:30:00Z'))).toEqual({
      from: '2026-12-23T23:00:00.000Z',
      to: '2026-12-24T22:59:59.999Z',
    });
  });

  it.each([
    ['25 hours', '2026-10-25T12:00:00Z', '2026-10-24T22:00:00.000Z', '2026-10-25T22:59:59.999Z'],
    ['23 hours', '2026-03-29T12:00:00Z', '2026-03-28T23:00:00.000Z', '2026-03-29T21:59:59.999Z'],
  ])('covers a day of %s when the clocks change', (_, now, from, to) => {
    vi.stubEnv('TZ', 'Europe/Berlin');

    expect(localDay(new Date(now))).toEqual({ from, to });
  });
});
