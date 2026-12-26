import { describe, expect, it } from 'vitest';

import { shop } from '../test/fixtures';
import { cost, firstChoice, isItem, ITEMS, kindOf, lookOf, named, shortName } from './items';

describe('items', () => {
  it('knows every item of the shop', () => {
    expect(shop(0).items.map(({ item }) => item)).toEqual(Object.keys(ITEMS));
    expect(shop(0).items.every(({ item, kind }) => kindOf(item).kind === kind)).toBe(true);
  });

  it('takes nothing else from an address', () => {
    expect(isItem('MAT_MOSS')).toBe(true);
    expect(isItem('MAT_GOLD')).toBe(false);
    expect(isItem('constructor')).toBe(false);
    expect(isItem(null)).toBe(false);
  });

  it.each([
    ['DIGITS_HEAVY', 'Heavy digits', 'Heavy digits cost', 'Heavy digits'],
    ['MAT_MOSS', 'the Moss mat', 'The Moss mat costs', 'Moss'],
    ['STICKERS_EARTH', 'the Earth sticker set', 'The Earth sticker set costs', 'Earth'],
  ] as const)('names %s in a sentence and on a button', (item, inside, beginning, short) => {
    expect([named(item), cost(item), shortName(item)]).toEqual([inside, beginning, short]);
  });

  it('changes only the part of the look that an item is for', () => {
    expect(lookOf('STICKERS_EARTH')).toEqual({ stickers: 'STICKERS_EARTH' });
    expect(lookOf('MAT_MOSS')).toEqual({ mat: 'MAT_MOSS' });
  });

  it('opens with something that the user can still buy', () => {
    expect(firstChoice(shop(0).items)).toBe('DIGITS_STICKERS');
    expect(firstChoice(shop(0, { DIGITS_STICKERS: '2026-12-01T10:00:00Z' }).items)).toBe(
      'DIGITS_SEGMENTS',
    );
    const everything = shop(0).items.map((item) => ({ ...item, is_owned: true }));
    expect(firstChoice(everything)).toBe('DIGITS_ROUND');
  });
});
