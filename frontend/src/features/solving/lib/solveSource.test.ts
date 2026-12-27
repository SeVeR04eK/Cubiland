import { expect, it } from 'vitest';

import { puzzlesOf, sourceQuery, sourceSearch } from './solveSource';

it('names a session or a cube in a request and in an address', () => {
  expect(sourceQuery('session-1')).toEqual({ session_id: 'session-1' });
  expect(sourceQuery('CUBE_4')).toEqual({ puzzle: 'CUBE_4' });
  expect(sourceSearch('session-1')).toBe('?session=session-1');
  expect(sourceSearch('CUBE_4')).toBe('?cube=4x4x4');
  expect(sourceSearch('CUBE_3')).toBe('');
});

it('lists the cubes of the sessions once, the smallest first', () => {
  const sessions = (['CUBE_4', 'CUBE_2', 'CUBE_4'] as const).map((puzzle) => ({ puzzle }));
  expect(puzzlesOf(sessions)).toEqual(['CUBE_2', 'CUBE_4']);
});
