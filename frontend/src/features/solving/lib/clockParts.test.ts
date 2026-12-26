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
  it('counts digits and points, and what is after the point for itself', () => {
    expect(clockWidth('1:02.45+')).toBe(
      'calc(3 * var(--digit-width) + 1 * var(--mark-width)' +
        ' + var(--fraction-size) * (3 * var(--digit-width) + 1 * var(--mark-width)))',
    );
    expect(clockWidth('DNF')).toMatch(/^calc\(3 \* var\(--digit-width\) \+ 0 /);
  });
});
