import { afterEach, describe, expect, it, vi } from 'vitest';

import { localTimeZone } from './timeZone';

function stubTimeZone(timeZone: string | undefined) {
  const { resolvedOptions } = Intl.DateTimeFormat.prototype;
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...resolvedOptions.call(this), timeZone: timeZone as string };
  });
}

describe('localTimeZone', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['Europe/Warsaw', 'Europe/Warsaw'],
    ['Etc/Unknown', 'UTC'],
    [undefined, 'UTC'],
  ])('turns %s into %s', (timeZone, name) => {
    stubTimeZone(timeZone);
    expect(localTimeZone()).toBe(name);
  });
});
