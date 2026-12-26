import { expect, it } from 'vitest';

import { formatWeek, weekAfter } from './weeks';

it('finds the week before and after, also in another year', () => {
  expect(weekAfter('2026-12-28', 1)).toBe('2027-01-04');
  expect(weekAfter('2026-12-28', -1)).toBe('2026-12-21');
});

it('names a week after its Monday', () => {
  expect(formatWeek(`${new Date().getFullYear()}-12-21`)).toBe('21 December');
});
