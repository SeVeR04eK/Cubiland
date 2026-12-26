import { createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '@/services/api';

import { countPageViews } from './pageViews';

vi.mock('@/services/api', () => ({ apiRequest: vi.fn(() => Promise.resolve()) }));

const page = { element: null };
const routes = [
  { path: '/', ...page },
  { path: '/timer', ...page },
  { path: '/algorithms/:caseId', ...page },
  { path: '/admin', ...page, children: [{ path: 'visits', ...page }] },
  { path: '/statistics/history', ...page, children: [{ path: ':solveId', ...page }] },
  { path: '*', ...page },
];

const counted = () => vi.mocked(apiRequest).mock.calls.map(([, options]) => options?.body);

async function open(...paths: string[]) {
  const router = createMemoryRouter(routes, { initialEntries: [paths[0]!] });
  countPageViews(router);
  await vi.advanceTimersByTimeAsync(1000);
  for (const path of paths.slice(1)) {
    await router.navigate(path);
    await vi.advanceTimersByTimeAsync(1000);
  }
  return router;
}

const stubReferrer = (address: string) =>
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(address);

describe('countPageViews', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(apiRequest).mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('counts every page once, without its query', async () => {
    await open('/', '/timer?session=1', '/timer?session=2', '/algorithms/pll-t');
    expect(counted()).toEqual([{ page: '/' }, { page: '/timer' }, { page: '/algorithms/pll-t' }]);
  });

  it('leaves out the id of what belongs to a user', async () => {
    await open('/statistics/history/3f2a');
    expect(counted()).toEqual([{ page: '/statistics/history/:solveId' }]);
  });

  it('does not count addresses that no page has', async () => {
    await open('/secret-name');
    expect(counted()).toEqual([]);
  });

  it('does not count the admin panel', async () => {
    await open('/admin', '/admin/visits', '/timer');
    expect(counted()).toEqual([{ page: '/timer' }]);
  });

  it('does not count a page that leads on at once', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/'] });
    countPageViews(router);
    await vi.advanceTimersByTimeAsync(300);
    await router.navigate('/timer');
    await vi.advanceTimersByTimeAsync(1000);
    expect(counted()).toEqual([{ page: '/timer' }]);
  });

  it('names the site that led here, for the first page only', async () => {
    stubReferrer('https://www.reddit.com/r/Cubers/?q=private');
    await open('/', '/timer');
    expect(counted()).toEqual([{ page: '/', referrer: 'www.reddit.com' }, { page: '/timer' }]);
  });

  it('does not name its own site', async () => {
    stubReferrer(`${window.location.origin}/timer`);
    await open('/');
    expect(counted()).toEqual([{ page: '/' }]);
  });

  it.each([{ globalPrivacyControl: true }, { doNotTrack: '1' }])(
    'counts nothing when the browser says %o',
    async (wish) => {
      vi.stubGlobal('navigator', { ...navigator, ...wish });
      await open('/');
      expect(counted()).toEqual([]);
    },
  );
});
