import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { FIRST_LOOK, type Look, useLook } from '@/shared/lib/look';
import { Toaster } from '@/shared/ui';

import type { ItemId, ItemKind, Shop, ShopItem } from '../api/shopApi';
import { CoinsPage } from '../ui/CoinsPage';
import { ShopLayout } from '../ui/ShopLayout';
import { ShopPage } from '../ui/ShopPage';
import { TryOut } from '../ui/TryOut';
import { YoursPage } from '../ui/YoursPage';

/** What the API sells. */
const PRICES: [ItemKind, Partial<Record<ItemId, number>>][] = [
  ['DIGITS', { DIGITS_ROUND: 0, DIGITS_STICKERS: 60, DIGITS_SEGMENTS: 80, DIGITS_HEAVY: 40 }],
  ['MAT', { MAT_SLATE: 0, MAT_MOSS: 40, MAT_NIGHT: 40, MAT_BRICK: 40, MAT_PLUM: 40 }],
  [
    'STICKERS',
    { STICKERS_CLASSIC: 0, STICKERS_PASTEL: 100, STICKERS_EARTH: 100, STICKERS_BRIGHT: 150 },
  ],
];

/** The shop as the API gives it to someone with these coins and items. */
export function shop(coins: number, bought: Partial<Record<ItemId, string>> = {}): Shop {
  const inUse: string[] = Object.values(FIRST_LOOK);
  return {
    coins,
    items: PRICES.flatMap(([kind, prices]) =>
      Object.entries(prices).map(([name, price]): ShopItem => {
        const item = name as ItemId;
        return {
          item,
          kind,
          price,
          is_on_sale: item !== 'MAT_PLUM',
          is_owned: price === 0 || item in bought,
          is_in_use: inUse.includes(item),
          bought_at: bought[item] ?? null,
        };
      }),
    ),
  };
}

export const lookWith = (changes: Partial<Look>): Look => ({ ...FIRST_LOOK, ...changes });

/** Answers the shop beside everything that the lessons answer. */
export function stubShop(
  answers: Parameters<typeof stubApi>[0] = {},
  saved: Parameters<typeof stubApi>[1] = {},
) {
  useLook.setState({ look: FIRST_LOOK, trying: {} });
  return stubApi({ '/shop': { status: 200, body: shop(120) }, ...answers }, saved);
}

export function renderShop(path = '/shop') {
  const router = createMemoryRouter(
    [
      {
        path: '/shop',
        element: <ShopLayout />,
        children: [
          { index: true, element: <ShopPage /> },
          { path: 'yours', element: <YoursPage /> },
        ],
      },
      { path: '/profile/coins', element: <CoinsPage /> },
      { path: '/timer', element: <TryOut /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={createTestClient()}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return router;
}
