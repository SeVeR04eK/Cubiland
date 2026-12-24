import { describe, expect, it } from 'vitest';

import { numberWord, numberWordCapital } from './numberWords';

describe('numberWord', () => {
  it.each([
    [0, 'no'],
    [1, 'one'],
    [9, 'nine'],
    [12, 'twelve'],
    [13, '13'],
  ])('writes %i as "%s"', (count, word) => {
    expect(numberWord(count)).toBe(word);
  });

  it('begins a sentence with a capital letter', () => {
    expect(numberWordCapital(9)).toBe('Nine');
    expect(numberWordCapital(13)).toBe('13');
  });
});
