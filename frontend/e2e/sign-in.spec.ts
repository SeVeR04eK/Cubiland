import { emailedPath } from './stack';
import { expect, newAccount, signIn, signUp, test } from './test';

test('a new user confirms the email, signs in and stays signed in', async ({ page }) => {
  const account = newAccount();
  await signUp(page, account);

  await page.goto(emailedPath(account.email, 'verify-email'));
  await expect(page.getByRole('heading', { name: 'Your email is confirmed' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email or username').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/welcome');

  // The access token is only in memory, so this needs the cookie of the session.
  await page.goto('/account');
  await expect(page.getByText(account.email)).toBeVisible();
});

test('an account cannot be used before its email is confirmed', async ({ page }) => {
  const account = newAccount();
  await signUp(page, account);

  await signIn(page, account.username, account.password);

  // The same answer as for a wrong password, so that nobody learns who has an account.
  await expect(page.getByRole('alert')).toContainText('Unable to sign in');
  await expect(page).toHaveURL('/login');
});

test('a wrong password does not sign in', async ({ page, account }) => {
  await signIn(page, account.username, 'wrong password here');

  await expect(page.getByRole('alert')).toContainText('Unable to sign in');
  await expect(page).toHaveURL('/login');
});

test('signing in leads to the page that asked for it, and signing out ends the session', async ({
  page,
  account,
}) => {
  await page.goto('/account');
  await expect(page).toHaveURL('/login');
  await page.getByLabel('Email or username').fill(account.username);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL('/account');

  await page.getByRole('button', { name: /^Account menu/ }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('You are signed out.')).toBeVisible();

  await page.goto('/account');
  await expect(page).toHaveURL('/login');
});

test('a forgotten password is replaced with a link from an email', async ({ page, account }) => {
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill(account.email);
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  await page.goto(emailedPath(account.email, 'reset-password'));
  await page.getByLabel('New password', { exact: true }).fill('left down left up');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('heading', { name: 'Your new password is saved' })).toBeVisible();

  await signIn(page, account.email, account.password);
  await expect(page.getByRole('alert')).toBeVisible();
  await signIn(page, account.email, 'left down left up');
  await expect(page).toHaveURL('/welcome');
});
