import { describe, expect, it } from 'vitest';

import { inWords, whatTheTimesSay } from './timesTexts';

describe('inWords', () => {
  it.each([
    [3_340, '3.34 s'],
    [83_450, '1:23.45'],
  ])('gives %i a unit only where it needs one', (ms, text) => {
    expect(inWords(ms, 2)).toBe(text);
  });
});

describe('whatTheTimesSay', () => {
  it.each([
    [
      [4_000, 4_000, 3_500, 3_500],
      'The best was 3.50 s. The second half was 0.50 s faster than the first.',
    ],
    [
      [4_000, 4_050, 4_000, 3_990],
      'The best was 3.99 s. The second half was as fast as the first.',
    ],
    [
      [3_000, 3_000, 4_000, 4_000],
      'The best was 3.00 s. You became slower towards the end, so rest your hands before the next ten.',
    ],
  ])('compares the halves of %j', (times, text) => {
    expect(whatTheTimesSay(times, 2)).toBe(text);
  });
});
