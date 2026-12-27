import type { HtmlTagDescriptor, Plugin } from 'vite';

/** What src/main.ts loads once the language is known. */
const APP = '/src/app/start.tsx';

/**
 * Loads with the page what the browser would otherwise find too late: the app, which
 * waits for the language, and the text font, which would only be asked for when the
 * first text is shown, so that this text would change its width.
 */
export function preloadStart(): Plugin {
  return {
    name: 'preload-start',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle = {} }) {
        const font = Object.keys(bundle).find((file) => /rubik-latin-wght-normal/.test(file));
        if (!font) throw new Error('The text font is not part of the build.');
        const app = Object.values(bundle).find(
          (file) => file.type === 'chunk' && file.facadeModuleId?.endsWith(APP),
        );
        if (app?.type !== 'chunk') throw new Error('The app is not part of the build.');

        const link = (file: string, attrs: Record<string, string>): HtmlTagDescriptor => ({
          tag: 'link',
          attrs: { ...attrs, crossorigin: '', href: `/${file}` },
          injectTo: 'head',
        });
        return [
          ...[app.fileName, ...app.imports]
            .filter((file) => !html.includes(`"/${file}"`))
            .map((file) => link(file, { rel: 'modulepreload' })),
          ...[...(app.viteMetadata?.importedCss ?? [])].map((file) =>
            link(file, { rel: 'stylesheet' }),
          ),
          link(font, { rel: 'preload', as: 'font', type: 'font/woff2' }),
        ];
      },
    },
  };
}
