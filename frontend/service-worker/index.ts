/**
 * Keeps the files of Cubiland on the device, so that it opens without a
 * connection. The answers of the API are never stored, only what every visitor gets.
 */

declare const self: ServiceWorkerGlobalScope;

/** The build puts its files in place of these two (vite/serviceWorker.ts). */
declare const FIRST_FILES: string[];
declare const ALL_FILES: string[];

const CACHE = 'cubiland';
const START = '/index.html';

// It takes over only once no page of the version before is open, which may still
// need its own files. There is no reason to hurry: pages always come from the server.
self.addEventListener('install', (event) => event.waitUntil(store()));
self.addEventListener('activate', (event) => event.waitUntil(tidy()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  // Google leads the browser to the API, which answers with cookies and another address.
  if (pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (pathname.startsWith('/assets/')) event.respondWith(loadFile(event));
});

async function store(): Promise<void> {
  const cache = await caches.open(CACHE);
  // Loaded first and stored last. If a new release comes in between, the files of
  // this one are gone and nothing is stored, rather than a page without its files.
  const page = await fetch(START, { cache: 'reload' });
  if (!page.ok) throw new Error(`The page was not loaded: ${page.status}`);
  const stored = new Set((await cache.keys()).map(({ url }) => new URL(url).pathname));
  await cache.addAll(FIRST_FILES.filter((file) => !stored.has(file)));
  await cache.put(START, page);
}

/** Drops the files of earlier versions. Those that have not changed keep their names. */
async function tidy(): Promise<void> {
  const cache = await caches.open(CACHE);
  const current = new Set([START, ...ALL_FILES]);
  const old = (await cache.keys()).filter(({ url }) => !current.has(new URL(url).pathname));
  await Promise.all(old.map((request) => cache.delete(request)));
  // The page that has started this worker loads the rest of its files through it.
  await self.clients.claim();
}

/** The app decides by the address what to show, so one page is enough for all. */
async function openPage(request: Request): Promise<Response> {
  try {
    return await fetch(request);
  } catch {
    return (await caches.match(START)) ?? Response.error();
  }
}

/** The name of a file changes with its content, so a stored one is never old. */
async function loadFile(event: FetchEvent): Promise<Response> {
  const cache = await caches.open(CACHE);
  // Nginx names the compression in "Vary", which says nothing about the content.
  const stored = await cache.match(event.request, { ignoreVary: true });
  if (stored) return stored;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(cache.put(event.request, response.clone()));
  return response;
}
