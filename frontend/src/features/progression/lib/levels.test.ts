import { describe, expect, it } from 'vitest';

import { LEVELS, withStars } from '../test/fixtures';
import { isComplete, nextSticker, starsText, stickersOf } from './levels';

describe('stickersOf', () => {
  it.each([
    [1, 0, 0],
    [1, 4, 0],
    [1, 40, 8],
    [1, 45, 9],
    [2, 40, 0],
    [2, 65, 2],
    [6, 5_000, 9],
  ])('level %i has with %i stars %i stickers', (level, stars, expected) => {
    expect(stickersOf(LEVELS[level - 1]!, stars)).toBe(expected);
  });
});

describe('nextSticker', () => {
  it.each([
    [0, 'Five place the first white sticker.'],
    [10, 'Five more place the next white sticker.'],
    [40, 'Five more place the last white sticker, and level 2 starts on green.'],
    [54, 'One more places the first green sticker.'],
    [675, '30 more place the first yellow sticker.'],
    [940, 'Five more place the last yellow sticker, and your cube is complete.'],
    [945, 'Every sticker is in place. Your cube is complete.'],
  ])('says with %i stars what comes next', (stars, expected) => {
    expect(nextSticker(withStars(stars))).toBe(expected);
  });
});

describe('isComplete', () => {
  it('needs the last sticker of the last face', () => {
    expect(isComplete(withStars(944))).toBe(false);
    expect(isComplete(withStars(945))).toBe(true);
  });
});

describe('starsText', () => {
  it.each([
    [0, 'You have no stars yet.'],
    [1, 'You have 1 star.'],
    [40, 'You have 40 stars.'],
  ])('counts %i', (stars, expected) => {
    expect(starsText(stars)).toBe(expected);
  });
});
