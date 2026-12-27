import { t } from '@lingui/core/macro';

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
    name: t`Round`,
    title: t`Round digits`,
    text: t`The digits that every timer begins with.`,
  },
  DIGITS_STICKERS: {
    name: t`Stickers`,
    title: t`Sticker digits`,
    text: t`Your times, built from cube stickers.`,
  },
  DIGITS_SEGMENTS: {
    name: t`Segments`,
    title: t`Segment digits`,
    text: t`Your times as on a competition timer.`,
  },
  DIGITS_HEAVY: {
    name: t`Heavy`,
    title: t`Heavy digits`,
    text: t`Your times, easy to read from across the room.`,
  },
  MAT_SLATE: {
    name: t`Slate`,
    title: t`Slate mat`,
    text: t`The dark side of every page in plain slate.`,
  },
  MAT_MOSS: {
    name: t`Moss`,
    title: t`Moss mat`,
    text: t`The dark side of every page in deep moss.`,
  },
  MAT_NIGHT: {
    name: t`Night`,
    title: t`Night mat`,
    text: t`The dark side of every page in night blue.`,
  },
  MAT_BRICK: {
    name: t`Brick`,
    title: t`Brick mat`,
    text: t`The dark side of every page in warm brick.`,
  },
  MAT_PLUM: {
    name: t`Plum`,
    title: t`Plum mat`,
    text: t`The dark side of every page in dark plum.`,
  },
  STICKERS_CLASSIC: {
    name: t`Classic`,
    title: t`Classic sticker set`,
    text: t`The colours that every cube begins with.`,
  },
  STICKERS_PASTEL: {
    name: t`Pastel`,
    title: t`Pastel sticker set`,
    text: t`Every cube in soft colours.`,
  },
  STICKERS_EARTH: {
    name: t`Earth`,
    title: t`Earth sticker set`,
    text: t`Every cube in the colours of clay, sand and leaves.`,
  },
  STICKERS_BRIGHT: {
    name: t`Bright`,
    title: t`Bright sticker set`,
    text: t`Every cube in the loudest colours.`,
  },
};

/** In the order of the shop. */
export const KINDS: { kind: ItemKind; title: string; part: LookPart }[] = [
  { kind: 'DIGITS', title: t`Timer digits`, part: 'digits' },
  { kind: 'MAT', title: t`Mats`, part: 'mat' },
  { kind: 'STICKERS', title: t`Sticker sets`, part: 'stickers' },
];

export const isItem = (value: string | null): value is ItemId =>
  value !== null && Object.hasOwn(ITEMS, value);

export const kindOf = (item: ItemId) => KINDS.find(({ kind }) => item.startsWith(`${kind}_`))!;

/** What the root element shows with this item in use. */
export const lookOf = (item: ItemId) => ({ [kindOf(item).part]: item });

const areMany = (item: ItemId) => kindOf(item).kind === 'DIGITS';

/** In a sentence: "Sticker digits" or "the Moss mat". */
export function named(item: ItemId): string {
  const { title } = ITEMS[item];
  return areMany(item) ? title : t`the ${title}`;
}

/** On a button: "Sticker digits" or "Moss". */
export const shortName = (item: ItemId) => ITEMS[item][areMany(item) ? 'title' : 'name'];

/** What the shop opens with: the first item that the user could still buy. */
export function firstChoice(items: ShopItem[]): ItemId {
  const offer = items.find((item) => item.is_on_sale && !item.is_owned) ?? items[0]!;
  return offer.item;
}
