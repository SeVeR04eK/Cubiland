import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';
import type { Look } from '@/shared/lib/look';

export type ItemKind = 'DIGITS' | 'MAT' | 'STICKERS';

export type ItemId =
  | 'DIGITS_ROUND'
  | 'DIGITS_STICKERS'
  | 'DIGITS_SEGMENTS'
  | 'DIGITS_HEAVY'
  | 'MAT_SLATE'
  | 'MAT_MOSS'
  | 'MAT_NIGHT'
  | 'MAT_BRICK'
  | 'MAT_PLUM'
  | 'STICKERS_CLASSIC'
  | 'STICKERS_PASTEL'
  | 'STICKERS_EARTH'
  | 'STICKERS_BRIGHT';

export interface ShopItem {
  item: ItemId;
  kind: ItemKind;
  /** 0 for the look that everyone begins with. */
  price: number;
  is_on_sale: boolean;
  is_owned: boolean;
  is_in_use: boolean;
  bought_at: string | null;
}

export interface Shop {
  coins: number;
  items: ShopItem[];
}

export interface CoinChange {
  source: 'ACHIEVEMENT' | 'CHALLENGE' | 'LESSON' | 'PURCHASE';
  /** The achievement, the id of the lesson, or the item. */
  reference: string;
  /** Below zero for a purchase. */
  amount: number;
  /** The coins of the user after it. */
  balance: number;
  happened_at: string;
}

export interface CoinHistory {
  coins: number;
  /** The latest first. */
  items: CoinChange[];
}

/** Loaded again wherever they are shown, because every lesson can bring coins. */
export const shopQuery = () =>
  queryOptions({
    queryKey: ['shop', 'items'],
    queryFn: ({ signal }) => apiRequest<Shop>('/shop', { signal }),
    staleTime: 0,
  });

export const coinsQuery = () =>
  queryOptions({
    queryKey: ['shop', 'coins'],
    queryFn: ({ signal }) => apiRequest<CoinHistory>('/shop/coins', { signal }),
    staleTime: 0,
  });

export const lookQuery = () =>
  queryOptions({
    queryKey: ['shop', 'look'],
    queryFn: ({ signal }) => apiRequest<Look>('/shop/look', { signal }),
  });

export const buyItem = (item: ItemId) =>
  apiRequest<Shop>(`/shop/items/${item}/buy`, { method: 'POST' });

export const putToUse = (item: ItemId) =>
  apiRequest<Look>(`/shop/items/${item}/use`, { method: 'POST' });
