import type { LookPart } from '@/shared/lib/look';

import type { ItemId, ItemKind, ShopItem } from '../api/shopApi';

interface ItemContent {
  /** In a list of its kind: "Moss". */
  name: string;
  /** For itself: "Moss mat". */
  title: string;
  text: string;
}

export const ITEMS: Record<ItemId, ItemContent> = {
  DIGITS_ROUND: {
    name: 'Round',
    title: 'Round digits',
    text: 'The digits that every timer begins with.',
  },
  DIGITS_STICKERS: {
    name: 'Stickers',
    title: 'Sticker digits',
    text: 'Your times, built from cube stickers.',
  },
  DIGITS_SEGMENTS: {
    name: 'Segments',
    title: 'Segment digits',
    text: 'Your times as on a competition timer.',
  },
  DIGITS_HEAVY: {
    name: 'Heavy',
    title: 'Heavy digits',
    text: 'Your times, easy to read from across the room.',
  },
  MAT_SLATE: {
    name: 'Slate',
    title: 'Slate mat',
    text: 'The dark side of every page in plain slate.',
  },
  MAT_MOSS: {
    name: 'Moss',
    title: 'Moss mat',
    text: 'The dark side of every page in deep moss.',
  },
  MAT_NIGHT: {
    name: 'Night',
    title: 'Night mat',
    text: 'The dark side of every page in night blue.',
  },
  MAT_BRICK: {
    name: 'Brick',
    title: 'Brick mat',
    text: 'The dark side of every page in warm brick.',
  },
  MAT_PLUM: {
    name: 'Plum',
    title: 'Plum mat',
    text: 'The dark side of every page in dark plum.',
  },
  STICKERS_CLASSIC: {
    name: 'Classic',
    title: 'Classic sticker set',
    text: 'The colours that every cube begins with.',
  },
  STICKERS_PASTEL: {
    name: 'Pastel',
    title: 'Pastel sticker set',
    text: 'Every cube in soft colours.',
  },
  STICKERS_EARTH: {
    name: 'Earth',
    title: 'Earth sticker set',
    text: 'Every cube in the colours of clay, sand and leaves.',
  },
  STICKERS_BRIGHT: {
    name: 'Bright',
    title: 'Bright sticker set',
    text: 'Every cube in the loudest colours.',
  },
};

/** In the order of the shop. */
export const KINDS: { kind: ItemKind; title: string; part: LookPart }[] = [
  { kind: 'DIGITS', title: 'Timer digits', part: 'digits' },
  { kind: 'MAT', title: 'Mats', part: 'mat' },
  { kind: 'STICKERS', title: 'Sticker sets', part: 'stickers' },
];

export const isItem = (value: string | null): value is ItemId =>
  value !== null && Object.hasOwn(ITEMS, value);

export const kindOf = (item: ItemId) => KINDS.find(({ kind }) => item.startsWith(`${kind}_`))!;

/** What the root element shows with this item in use. */
export const lookOf = (item: ItemId) => ({ [kindOf(item).part]: item });

const areMany = (item: ItemId) => kindOf(item).kind === 'DIGITS';

/** In a sentence: "Sticker digits" or "the Moss mat". */
export const named = (item: ItemId) =>
  areMany(item) ? ITEMS[item].title : `the ${ITEMS[item].title}`;

/** At the beginning of one: "Sticker digits cost", "The Moss mat costs". */
export const cost = (item: ItemId) =>
  areMany(item) ? `${ITEMS[item].title} cost` : `The ${ITEMS[item].title} costs`;

/** On a button: "Sticker digits" or "Moss". */
export const shortName = (item: ItemId) => ITEMS[item][areMany(item) ? 'title' : 'name'];

/** What the shop opens with: the first item that the user could still buy. */
export function firstChoice(items: ShopItem[]): ItemId {
  const offer = items.find((item) => item.is_on_sale && !item.is_owned) ?? items[0]!;
  return offer.item;
}
