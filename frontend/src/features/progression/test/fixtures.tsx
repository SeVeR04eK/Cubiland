import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';

import { jsonResponse } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import type { Achievement, AchievementId, Achievements } from '../api/achievementsApi';
import { AchievementsPage } from '../ui/AchievementsPage';
import { ProfileLayout } from '../ui/ProfileLayout';
import { StarsPage } from '../ui/StarsPage';

/** The rules of the API: what it takes, and what it is worth. */
const RULES: [AchievementId, stars: number, Achievement['unit'], target: number][] = [
  ['FIRST_SOLVE', 10, 'SOLVES', 1],
  ['OFF_THE_GROUND', 10, 'LESSONS', 1],
  ['SUB_60', 20, 'MILLISECONDS', 60_000],
  ['CENTURY', 30, 'SOLVES', 100],
  ['SHARP_EYE', 30, 'ANSWERS', 10],
  ['SUB_30', 50, 'MILLISECONDS', 30_000],
  ['PLL_COMPLETE', 50, 'CASES', 21],
  ['FIVE_HUNDRED', 60, 'SOLVES', 500],
  ['BEGINNER_GRADUATE', 100, 'LESSONS', 9],
  ['SUB_20', 100, 'MILLISECONDS', 20_000],
  ['OLL_COMPLETE', 100, 'CASES', 57],
  ['THOUSAND', 100, 'SOLVES', 1_000],
  ['SUB_15', 150, 'MILLISECONDS', 15_000],
  ['SUB_10', 200, 'MILLISECONDS', 10_000],
];

export const LEVELS = [0, 45, 135, 270, 450, 675].map((starts_at, index) => ({
  level: index + 1,
  starts_at,
  stars_per_sticker: 5 * (index + 1),
}));

/** The answer of the API for someone who has earned these achievements at these times. */
export function achievements(
  earned: Partial<Record<AchievementId, string>> = {},
  current: Partial<Record<Achievement['unit'], number>> = {},
): Achievements {
  const items = RULES.map(([achievement, stars, unit, target]): Achievement => ({
    achievement,
    stars,
    unit,
    target,
    earned_at: earned[achievement] ?? null,
    current: current[unit] ?? (unit === 'MILLISECONDS' ? null : 0),
  }));
  const stars = items.reduce((sum, item) => sum + (item.earned_at ? item.stars : 0), 0);
  return withStars(stars, items);
}

export const withStars = (stars: number, items: Achievement[] = []): Achievements => ({
  stars,
  level: LEVELS.findLast(({ starts_at }) => starts_at <= stars)!.level,
  levels: LEVELS,
  items,
});

/** Everything but the achievements, and the coins if they are given, is empty. */
export function stubProgression(answer: () => Response | Promise<Response>, coins?: unknown) {
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const path = String(input);
    if (path.includes('/progression/achievements')) return Promise.resolve(answer());
    const body =
      coins && path.includes('/shop/coins') ? coins : { items: [], pagination: { total: 0 } };
    return Promise.resolve(jsonResponse(200, body));
  });
}

export function renderProfile(path = '/profile') {
  const router = createMemoryRouter(
    [
      {
        path: '/profile',
        element: <ProfileLayout />,
        children: [
          { index: true, element: <AchievementsPage /> },
          { path: 'stars', element: <StarsPage /> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={createTestClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
