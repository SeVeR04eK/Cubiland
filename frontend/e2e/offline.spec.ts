import { expect, signIn, test } from './test';

test('the timer works without a connection, and its solves are saved afterwards', async ({
  page,
  context,
  account,
}) => {
  await signIn(page, account.username, account.password);
  await expect(page).toHaveURL('/welcome');
  // The app is stored in the browser, together with what finds a scramble.
  await page.evaluate('navigator.serviceWorker.ready.then(() => undefined)');

  await context.setOffline(true);
  await page.goto('/');
  await page.getByRole('button', { name: 'Use the timer' }).click();
  // Once there is a scramble, which also has to be found without a connection.
  await expect(page.getByRole('button', { name: 'Start solve' })).toBeEnabled();
  await page.keyboard.down('Space');
  await page.waitForTimeout(500);
  await page.keyboard.up('Space');
  await page.waitForTimeout(500);
  await page.keyboard.press('Space');
  await expect(page.getByText('It waits here until you are connected.')).toBeVisible();

  await context.setOffline(false);
  await page.getByRole('button', { name: 'Save your solves' }).click();

  await expect(page).toHaveURL('/timer');
  // A reload while the session is renewed would end it, as its token was used already.
  await expect(page.getByRole('button', { name: /^Account menu/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'See this solve' })).toBeVisible();
});
