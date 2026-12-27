import { defineConfig } from '@lingui/cli';
import { formatter } from '@lingui/format-po';

export default defineConfig({
  sourceLocale: 'en',
  // The languages into which the texts are translated, finished or not, such as "de".
  // "npm run texts" keeps a file for each of them.
  locales: [],
  catalogs: [
    {
      path: '<rootDir>/src/locales/{locale}',
      include: ['src'],
      exclude: ['**/*.test.*', '**/test/**'],
    },
  ],
  // Line numbers would change the files with nearly every commit.
  format: formatter({ lineNumbers: false }),
  runtimeConfigModule: {
    i18n: ['@/shared/i18n', 'i18n'],
    Trans: ['@/shared/i18n', 'Trans'],
  },
  macro: { jsxPlaceholderDefaults: { b: 'bold', strong: 'bold', em: 'emphasis', br: 'break' } },
});
