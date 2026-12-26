import { describe, expect, it } from 'vitest';

import { ALGORITHMS } from './algorithms';
import { holdingOf, recognitionOf } from './recognition';

const oll = ALGORITHMS.filter(({ set }) => set === 'OLL');
const named = (name: string) => ALGORITHMS.find((algorithm) => algorithm.name === name)!;
const holding = (number: number) => holdingOf(oll.find(({ id }) => id === `oll-${number}`)!);

describe('holdingOf', () => {
  it.each([
    [27, 'One yellow corner is already up. Hold it at the front left.'],
    [26, 'One yellow corner is already up. Hold it at the back right.'],
    [23, 'Two yellow corners are already up. Hold them at the front.'],
    [25, 'Two yellow corners are already up. Hold them at the back right and the front left.'],
    [
      22,
      'The yellow cross is there, but no corner. Hold the cube so that two yellow corners face the left.',
    ],
    [
      1,
      'Only the middle is yellow. Hold the cube so that two yellow corners face the right and two the left.',
    ],
    [4, 'Only the middle and one corner are yellow. Hold the corner at the back right.'],
    [18, 'Only the middle and two corners are yellow. Hold the corners at the back.'],
    [20, 'The middle and all four corners are yellow. It is the same from every side.'],
    [
      45,
      'You see a yellow line and two corners. Hold the line from left to right, with the corners at the right.',
    ],
    [
      46,
      'You see a yellow line and two corners. Hold the line from back to front, with the corners at the left.',
    ],
    [
      51,
      'You see a yellow line and no corner. Hold the line from left to right, with two yellow corners facing the right.',
    ],
    [55, 'You see a yellow line and no corner. Hold the line from left to right.'],
    [57, 'You see a yellow line and all four corners. Hold the line from left to right.'],
    [
      5,
      'You see two yellow edges and one corner. Hold the edges at the right and the front, with the corner at the front right.',
    ],
    [48, 'You see two yellow edges and no corner. Hold the edges at the back and the left.'],
  ])('says how to hold OLL %i', (number, text) => {
    expect(holding(number)).toBe(text);
  });

  it('has a complete text for every case', () => {
    for (const algorithm of oll) {
      expect(holdingOf(algorithm)).toMatch(/^[A-Z][a-z ,]+\. [A-Z][a-z ,]+\.$/);
    }
  });
});

describe('recognitionOf', () => {
  it.each([
    [
      'T',
      'Two matching corners with a different edge between them sit on the left side. Next to them, on the front and the back, are two blocks of two.',
    ],
    ['F', 'The left side is finished. No other side has two matching stickers.'],
    [
      'Jb',
      'Three matching stickers on the left side and a block of two on every other side. The block on the back touches the finished side.',
    ],
    [
      'Ra',
      'Two matching corners with a different edge between them sit on the left side. The only block of two is on the front, next to them.',
    ],
    [
      'Gb',
      'Two matching corners with a different edge between them sit on the left side. The only block of two is on the right side, towards the back.',
    ],
    [
      'Aa',
      'Two matching corners with a different edge between them sit on the back side. The front and the left have a block of two each.',
    ],
    [
      'Ua',
      'The back side is finished. On the others, a different edge sits between two matching corners. On the front, that edge has the colour of the right side.',
    ],
    [
      'H',
      'Every side has two matching corners. The edge between them has the colour of the opposite side.',
    ],
    [
      'Z',
      'Every side has two matching corners. The edge between them has the colour of a neighbouring side.',
    ],
    ['E', 'No side has two matching stickers.'],
    ['V', 'The back and the left have a block of two each. The blocks meet at their corner.'],
    ['Y', 'The front and the right have a block of two each. The blocks do not touch.'],
    ['Na', 'Every side has a block of two. On the front, it is on the right.'],
    [
      'OLL 27',
      'One yellow corner is already up. Hold it at the front left. The yellow of the other three corners faces the front, the right and the back.',
    ],
    [
      'OLL 1',
      'Only the middle is yellow. Hold the cube so that two yellow corners face the right and two the left.',
    ],
    [
      'OLL 22',
      'The yellow cross is there, but no corner. Hold the cube so that two yellow corners face the left. The other two face the front and the back.',
    ],
    [
      'OLL 43',
      'You see two yellow edges and two corners. Hold the edges at the back and the left, with the corners at the back. The yellow of the other two corners faces the front.',
    ],
    [
      'OLL 55',
      'You see a yellow line and no corner. Hold the line from left to right. Two yellow corners face the front and two the back.',
    ],
  ])('tells how to spot %s', (name, text) => {
    expect(recognitionOf(named(name))).toBe(text);
  });

  it('tells every case from every other one', () => {
    const texts = ALGORITHMS.map(recognitionOf);

    expect(new Set(texts).size).toBe(119);
    for (const text of texts) expect(text).toMatch(/^([A-Z][a-z ,]+\. ?)+$/);
  });
});

describe('recognitionOf a case of F2L', () => {
  it.each([
    [
      4,
      'The corner is above its slot, with white to the right. The edge is on top at the back, with the colour of the front up.',
    ],
    [
      17,
      'The corner is above its slot, with white up. The edge is on top at the right, with the colour of the front up.',
    ],
    [
      25,
      'The corner is in its slot, with white down, as it should be. The edge is on top at the right, with the colour of the front up.',
    ],
    [
      32,
      'The corner is above its slot, with white up. The edge is in its slot, the right way round.',
    ],
    [
      37,
      'The corner is in its slot, with white down, as it should be. The edge is in its slot, but the wrong way round.',
    ],
  ])('says where the pieces of F2L %i are', (number, text) => {
    expect(recognitionOf(named(`F2L ${number}`))).toBe(text);
  });
});
