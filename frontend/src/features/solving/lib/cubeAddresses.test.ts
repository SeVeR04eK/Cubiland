import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetAddress, parseAddress, saveAddress, savedAddress } from './cubeAddresses';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('parseAddress', () => {
  it('takes an address with colons, hyphens or nothing between its digits', () => {
    expect(parseAddress(' ab:12:34:5d:34:12 ')).toBe('AB:12:34:5D:34:12');
    expect(parseAddress('AB-12-34-5D-34-12')).toBe('AB:12:34:5D:34:12');
    expect(parseAddress('ab12345d3412')).toBe('AB:12:34:5D:34:12');
  });

  it('refuses anything else, such as what a Mac shows on the page of Chrome', () => {
    expect(parseAddress('AB:12:34:5D:34')).toBeNull();
    expect(parseAddress('GB:12:34:5D:34:12')).toBeNull();
    expect(parseAddress('5F0B7A3C-0000-4B4E-9E4E-0E3A2B9C1D11')).toBeNull();
  });
});

describe('the saved addresses', () => {
  it('belong to one cube each', () => {
    saveAddress('a', 'AB:12:34:5D:34:12');
    saveAddress('b', 'AB:12:34:5D:34:13');
    forgetAddress('a');
    expect(savedAddress('a')).toBeNull();
    expect(savedAddress('b')).toBe('AB:12:34:5D:34:13');
  });

  it('are asked for again when the browser keeps nothing or something broken', () => {
    for (const broken of ['{', 'null']) {
      localStorage.setItem('cubiland-cube-addresses', broken);
      expect(savedAddress('a')).toBeNull();
      expect(() => forgetAddress('a')).not.toThrow();
    }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    expect(() => saveAddress('a', 'AB:12:34:5D:34:12')).not.toThrow();
  });
});
