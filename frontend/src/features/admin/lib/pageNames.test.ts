import { expect, it } from 'vitest';

import { pageNames } from './pageNames';

const COURSES = [
  { id: 'c1', title: 'CFOP', sections: [{ lessons: [{ id: 'l1', title: 'Ready pairs' }] }] },
] as Parameters<typeof pageNames>[0];

it.each([
  ['/courses/c1', 'CFOP'],
  ['/courses/c1/lessons/l1', 'CFOP: Ready pairs'],
  ['/courses/c1/lessons/l1/complete', 'CFOP: Ready pairs, completed'],
  // Archived since then, so nobody but the panel knows the title.
  ['/courses/c1/lessons/gone', '/courses/c1/lessons/gone'],
  ['/courses/gone', '/courses/gone'],
  ['/timer', '/timer'],
])('calls %s %s', (path, name) => {
  expect(pageNames(COURSES)(path)).toBe(name);
});
