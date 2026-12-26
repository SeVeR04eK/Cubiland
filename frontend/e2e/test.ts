import { randomUUID } from 'node:crypto';

import { expect, test as base, type Page } from '@playwright/test';

import { emailedPath } from './stack';

export { expect };

interface Account {
  username: string;
  email: string;
  password: string;
}

export const test = base.extend<{ account: Account }>({
  /** Fails a test for what a user does not see, such as a script that the CSP blocks. */
  page: async ({ page }, provide) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(String(error)));
    page.on('console', (message) => {
      // The browser reports every refused request. The tests check the answers themselves.
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
        problems.push(message.text());
      }
    });
    await provide(page);
    expect(problems).toEqual([]);
  },

  /** A new user with a confirmed email address, who is not signed in. */
  account: async ({ page }, provide) => {
    const account = newAccount();
    await signUp(page, account);
    await page.goto(emailedPath(account.email, 'verify-email'));
    await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
    await provide(account);
  },
});

export function newAccount(): Account {
  const username = `cuber_${randomUUID().slice(0, 8)}`;
  return { username, email: `${username}@example.test`, password: 'right up right down' };
}

export async function signUp(page: Page, { username, email, password }: Account) {
  await page.goto('/register');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
}

export async function signIn(page: Page, identifier: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email or username').fill(identifier);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
