import { describe, expect, it } from 'vitest';

import { pathAfterSignIn } from './redirect';

const from = (path: string) => `?from=${encodeURIComponent(path)}`;

describe('pathAfterSignIn', () => {
  it('reads the page from the router, and from the address after a visit to Google', () => {
    expect(pathAfterSignIn({ state: { from: '/timer?x=1#y' }, search: '' })).toBe('/timer?x=1#y');
    expect(pathAfterSignIn({ state: null, search: from('/timer?x=1#y') })).toBe('/timer?x=1#y');
    expect(pathAfterSignIn({ state: null, search: '' })).toBe('/');
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/ok\\evil',
    '/\t/evil.example',
    'timer',
    '/login?from=/timer',
    '/register',
  ])('does not lead to %s', (path) => {
    expect(pathAfterSignIn({ state: null, search: from(path) })).toBe('/');
    expect(pathAfterSignIn({ state: { from: path }, search: '' })).toBe('/');
  });
});
