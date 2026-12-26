import { expect, test } from './test';

// What a search engine or a messenger reads: the answer of the server, without running the app.
test('a page for visitors describes itself in its HTML', async ({ request }) => {
  const page = await (await request.get('/algorithms/pll-t')).text();
  expect(page).toContain('<title>T (PLL) · Cubiland</title>');
  expect(page).toContain("T perm: R U R' U' R' F R2 U' R' U' R U R' F'.");
  expect(page).toContain('<meta property="og:image" content="https://localhost/preview.png">');

  // The folder with the cases has the same address as the list.
  expect(await (await request.get('/algorithms')).text()).toContain('PLL algorithms · Cubiland');
  expect(await (await request.get('/statistics')).text()).toContain('<title>Cubiland</title>');
});

test('search engines find the pages for visitors', async ({ request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain(
    'Sitemap: https://localhost/sitemap.xml',
  );
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const paths = [...sitemap.matchAll(/<loc>https:\/\/localhost(.*?)<\/loc>/g)].map(
    ([, path]) => path,
  );
  expect(paths).toContain('/timer');
  for (const path of paths) expect((await request.get(path)).ok(), path).toBe(true);
});
