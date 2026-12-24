import { describe, expect, it } from 'vitest';

import { clockParts, clockWidth } from './clockParts';

describe('clockParts', () => {
  it.each([
    ['1:03.07', '1:03', '.07'],
    ['58.41+', '58', '.41+'],
    ['12', '12', ''],
    ['DNF', 'DNF', ''],
  ])('takes %s apart at the point', (text, whole, fraction) => {
    expect(clockParts(text)).toEqual({ whole, fraction });
  });
});

describe('clockWidth', () => {
  it('grows with every digit, and less after the point', () => {
    expect(clockWidth('0.00')).toBeCloseTo(1.54, 2);
    expect(clockWidth('10') - clockWidth('9')).toBeGreaterThan(
      clockWidth('9.10') - clockWidth('9.1'),
    );
    expect(clockWidth('1:02:03.45')).toBeGreaterThan(clockWidth('12:03.45'));
  });
});
