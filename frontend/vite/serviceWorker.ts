import type { Plugin, Rolldown } from 'vite';

const WORKER = 'sw.js';

/**
 * The parts of cubing.js that find a scramble for the 3×3×3. Each of them loads
 * the next one only when it needs it, so the page alone does not lead to them.
 */
const SCRAMBLER = [
  'scramble-',
  'search-worker-entry-',
  'inside-',
  'search-dynamic-solve-3x3x3-',
].map((name) => `assets/${name}`);

/** These files with those that they import at once. */
function withImports(names: string[], bundle: Rolldown.OutputBundle): Set<string> {
  const found = new Set<string>();
  const add = (name: string) => {
    if (found.has(name)) return;
    found.add(name);
    const file = bundle[name];
    if (file?.type === 'chunk') file.imports.forEach(add);
  };
  names.forEach(add);
  return found;
}

/**
 * Builds the service worker, which stands at the top of the site because it can
 * only look after the pages below its own address. It gets the names of all files
 * of the build, and of those that the app needs to open and to run the timer.
 */
export function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    buildStart() {
      this.emitFile({ type: 'chunk', id: './service-worker/index.ts', fileName: WORKER });
    },
    generateBundle(_options, bundle) {
      const worker = bundle[WORKER];
      const start = bundle['index.html'];
      if (worker?.type !== 'chunk') throw new Error('The service worker is not part of the build.');
      if (start?.type !== 'asset') throw new Error('index.html is not part of the build.');

      const files = Object.keys(bundle).filter((file) => file.startsWith('assets/'));
      const html = String(start.source);
      const app = files.filter((file) => html.includes(`"/${file}"`));
      const scrambler = SCRAMBLER.map((name) => {
        const file = files.find((candidate) => candidate.startsWith(name));
        if (!file) throw new Error(`The build has no part of cubing.js named "${name}".`);
        return file;
      });

      const lists = {
        FIRST_FILES: [...withImports([...app, ...scrambler], bundle)],
        ALL_FILES: files,
      };
      for (const [name, list] of Object.entries(lists)) {
        if (!worker.code.includes(name))
          throw new Error(`The service worker does not use ${name}.`);
        const paths = list.map((file) => `/${file}`);
        worker.code = worker.code.replaceAll(name, JSON.stringify(paths));
      }
    },
  };
}
