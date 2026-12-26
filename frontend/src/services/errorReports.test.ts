import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const send = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const sent = () => send.mock.calls.map(([, init]) => JSON.parse(String(init.body)) as unknown);

let reports: typeof import('./errorReports');

beforeEach(async () => {
  send.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
  // Every page load starts to count from the beginning.
  vi.resetModules();
  reports = await import('./errorReports');
  window.history.replaceState(null, '', '/reset-password?token=secret');
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

it('sends what happened and where, without the query of the address', () => {
  const error = new TypeError('x is undefined');
  reports.reportError(error);

  expect(send.mock.calls[0]?.[0]).toBe('/api/v1/client-errors');
  expect(sent()).toEqual([
    { message: 'TypeError: x is undefined', stack: error.stack, page: '/reset-password' },
  ]);
});

it('sends each error once and at most five', () => {
  for (const name of ['a', 'a', 'b', 'c', 'd', 'e', 'f']) reports.reportError(name);

  expect(sent()).toMatchObject(['a', 'b', 'c', 'd', 'e'].map((message) => ({ message })));
});

it('reports an object that cannot become a string', () => {
  reports.reportError(Object.create(null));

  expect(sent()).toMatchObject([{ message: 'Unknown error' }]);
});

it('leaves out answers of the API and errors of other scripts', async () => {
  const { ApiError: CurrentApiError } = await import('./api');
  const extension = new Error('broken');
  extension.stack = 'Error: broken\n    at chrome-extension://abc/content.js:1:1';

  reports.reportError(new CurrentApiError(500, 'INTERNAL_SERVER_ERROR', 'Failed'));
  reports.reportError('Script error.');
  reports.reportError('ResizeObserver loop completed with undelivered notifications.');
  reports.reportError(extension);

  expect(send).not.toHaveBeenCalled();
});

it('reports what nothing else handles', () => {
  reports.startErrorReports();
  window.dispatchEvent(new ErrorEvent('error', { error: new Error('one') }));
  window.dispatchEvent(
    Object.assign(new Event('unhandledrejection'), { reason: new Error('two') }),
  );

  expect(sent()).toMatchObject([{ message: 'Error: one' }, { message: 'Error: two' }]);
});
