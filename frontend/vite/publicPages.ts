import { type AliasOptions, type Plugin, runnerImport } from 'vite';

interface Page {
  path: string;
  title: string;
  description: string;
}

interface Options {
  /** The address of the site, such as "https://cubiland.example". Previews need whole addresses. */
  siteUrl: string;
  alias: AliasOptions;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

/** Puts the title and the description of a page in the place of those of the start page. */
function describe(html: string, { title, description }: Page): string {
  const texts: [RegExp, string][] = [
    [/(<title>)[^<]*/, title],
    [/(<meta\s+name="description"\s+content=")[^"]*/, description],
    [/(<meta\s+property="og:title"\s+content=")[^"]*/, title],
    [/(<meta\s+property="og:description"\s+content=")[^"]*/, description],
  ];
  return texts.reduce((page, [place, text]) => {
    if (!place.test(page)) throw new Error(`index.html has nothing that matches ${place}.`);
    // A function, because a text could contain "$1".
    return page.replace(place, (_match, before: string) => before + escapeHtml(text));
  }, html);
}

/**
 * Writes an HTML file for every page in `src/app/publicPages.ts`, which Nginx
 * serves at the address of the page, and the files that lead search engines there.
 */
export function publicPages({ siteUrl, alias }: Options): Plugin {
  return {
    name: 'public-pages',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: () =>
      // In this order: what follows the address belongs to that picture.
      [
        ['og:image', `${siteUrl}/preview.png`],
        ['og:image:width', '1200'],
        ['og:image:height', '630'],
        ['og:image:alt', 'A cube whose top layer is being turned'],
      ].map(([property, content]) => ({
        tag: 'meta',
        attrs: { property, content },
        injectTo: 'head',
      })),
    async generateBundle(_options, bundle) {
      const start = bundle['index.html'];
      if (start?.type !== 'asset') throw new Error('index.html is not part of the build.');
      const html = String(start.source);

      const { module } = await runnerImport<{ PUBLIC_PAGES: Page[] }>('./src/app/publicPages.ts', {
        configFile: false,
        resolve: { alias },
      });
      const emit = (fileName: string, source: string) =>
        this.emitFile({ type: 'asset', fileName, source });

      for (const page of module.PUBLIC_PAGES) {
        emit(`${page.path.slice(1)}.html`, describe(html, page));
      }
      const addresses = ['/', ...module.PUBLIC_PAGES.map(({ path }) => path)].map(
        (path) => `  <url><loc>${siteUrl}${path}</loc></url>\n`,
      );
      emit(
        'sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${addresses.join('')}</urlset>\n`,
      );
      emit('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
    },
  };
}
