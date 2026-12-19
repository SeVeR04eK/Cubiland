import { describe, expect, it } from 'vitest';

import { resolveApiBaseUrl } from './env';

describe('resolveApiBaseUrl', () => {
  it.each([undefined, '', '   '])('falls back to /api/v1 for %j', (value) => {
    expect(resolveApiBaseUrl(value)).toBe('/api/v1');
  });

  it('strips trailing slashes', () => {
    expect(resolveApiBaseUrl('https://api.example.com/api/v1//')).toBe(
      'https://api.example.com/api/v1',
    );
  });

  it('keeps a value without a trailing slash as is', () => {
    expect(resolveApiBaseUrl('/api/v1')).toBe('/api/v1');
  });
});
