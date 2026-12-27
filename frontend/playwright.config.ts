import { defineConfig, devices } from '@playwright/test';

// Tests of the whole application in a browser. They run on the images of
// production, so they also notice when Nginx or its security headers break a page.
export default defineConfig({
  testDir: 'e2e',
  // Every test has an account of its own.
  fullyParallel: true,
  globalSetup: './e2e/stack.ts',
  outputDir: 'node_modules/.tmp/e2e',
  // A test that somebody left on "only" would hide all the others.
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: 'https://localhost:8443',
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // A service worker is not covered by ignoreHTTPSErrors.
        launchOptions: { args: ['--ignore-certificate-errors'] },
      },
    },
  ],
});
