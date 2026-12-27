import { beforeEach, expect, it, vi } from 'vitest';

import { startServiceWorker } from './serviceWorker';

const register = vi.fn(() => Promise.resolve());

function pageIs(state: DocumentReadyState) {
  vi.spyOn(document, 'readyState', 'get').mockReturnValue(state);
}

beforeEach(() => {
  register.mockClear();
  vi.stubEnv('PROD', true);
  vi.stubGlobal('navigator', { serviceWorker: { register } });
});

it('waits until the page is loaded', () => {
  pageIs('interactive');
  startServiceWorker();
  expect(register).not.toHaveBeenCalled();

  window.dispatchEvent(new Event('load'));
  expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js');
});

it('starts at once when the page was loaded before the app', () => {
  pageIs('complete');
  startServiceWorker();
  expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js');
});

it('is left out by the dev server, which has no such file', () => {
  vi.stubEnv('PROD', false);
  pageIs('complete');
  startServiceWorker();
  expect(register).not.toHaveBeenCalled();
});
