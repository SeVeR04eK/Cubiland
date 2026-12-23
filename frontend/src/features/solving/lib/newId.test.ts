import { afterEach, describe, expect, it, vi } from 'vitest';

import { newId } from './newId';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns a new UUID v4 each time', () => {
    expect(newId()).toMatch(UUID_V4);
    expect(newId()).not.toBe(newId());
  });

  it('works on a page without HTTPS, where randomUUID is missing', () => {
    const { crypto } = globalThis;
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });

    expect(newId()).toMatch(UUID_V4);
    expect(newId()).not.toBe(newId());
  });
});
