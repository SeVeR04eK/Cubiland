import { describe, expect, it } from 'vitest';

import { ALGORITHMS } from './algorithms';
import { holdingOf } from './recognition';

const oll = ALGORITHMS.filter(({ set }) => set === 'OLL');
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
