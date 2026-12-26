import { expect, it } from 'vitest';

import { splitMoves } from '@/shared/lib/cubeState';

import { randomMoves } from './randomMoves';

it('has no move that undoes or repeats the one before', () => {
  const axis = (face: string) => ['UD', 'LR', 'FB'].findIndex((pair) => pair.includes(face));

  for (let round = 0; round < 400; round += 1) {
    const faces = splitMoves(randomMoves(10)).map((move) => move.charAt(0));
    expect(faces).toHaveLength(10);
    faces.forEach((face, index) => {
      const [before, earlier] = [faces[index - 1], faces[index - 2]];
      expect(face).not.toBe(before);
      if (before && earlier && axis(before) === axis(face)) {
        expect(axis(earlier)).not.toBe(axis(face));
      }
    });
  }
});
