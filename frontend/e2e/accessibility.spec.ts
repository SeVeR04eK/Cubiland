import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect, signIn, test } from './test';

const FOR_VISITORS = [
  '/',
  '/login',
  '/register',
  '/courses',
  '/algorithms',
  '/algorithms/pll-t',
  '/practice',
  '/practice/white-cross/run',
  '/timer',
  '/community',
  '/privacy',
];
const FOR_USERS = [
  '/welcome',
  '/timer',
  '/statistics',
  '/statistics/history',
  '/profile',
  '/profile/stars',
  '/shop',
  '/account',
  '/account/edit',
  '/settings',
  '/community/challenges',
];

/** Opens the pages, and names every rule that one of them breaks and where. */
async function expectNoProblems(page: Page, paths: string[]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page }).analyze();
      const found = violations.map(({ id, nodes }) => ({ id, at: nodes.map((node) => node.html) }));
      expect.soft(found, `${path} in ${colorScheme}`).toEqual([]);
    }
  }
}

test('the pages for visitors keep to the rules of accessibility', async ({ page }) => {
  test.slow();
  await expectNoProblems(page, FOR_VISITORS);
});

test('the pages of a user keep to the rules of accessibility', async ({ page, account }) => {
  test.slow();
  await signIn(page, account.username, account.password);
  await expect(page).toHaveURL('/welcome');
  await expectNoProblems(page, FOR_USERS);
});
