import { expect, it } from 'vitest';

import { paragraphsOf } from './paragraphs';

it('begins a paragraph after an empty line', () => {
  expect(paragraphsOf('One.\nStill one.\n\nTwo.\n  \n\n Three. \n')).toEqual([
    'One.\nStill one.',
    'Two.',
    'Three.',
  ]);
});
