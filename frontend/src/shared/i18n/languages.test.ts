import { describe, expect, it } from 'vitest';

import { isLanguage, LANGUAGE_CODES, languageOf, pickLanguage } from './languages';

describe('languages', () => {
  it.each([
    [['en-US', 'en'], 'en'],
    [['xx', 'EN-gb'], 'en'],
    [['xx'], 'en'],
    [[], 'en'],
  ])('picks a language for a browser that wants %j', (wanted, language) => {
    expect(pickLanguage(wanted)).toBe(language);
  });

  it('knows only the languages that there are', () => {
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('toString')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });

  it.each(LANGUAGE_CODES)('writes dates and numbers of "%s" in a known way', (code) => {
    const { locale } = languageOf(code);
    expect(Intl.DateTimeFormat.supportedLocalesOf(locale)).toEqual([locale]);
  });
});
