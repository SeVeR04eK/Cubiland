import { expect, it } from 'vitest';

import { countOf } from './countOf';

it.each([
  [0, '0 solves'],
  [1, '1 solve'],
  [64, '64 solves'],
  [12_843, '12,843 solves'],
])('writes %i as "%s"', (value, text) => {
  expect(countOf(value, 'solve')).toBe(text);
});
