import { compileMessage } from '@lingui/message-utils/compileMessage';
import { generateMessageId } from '@lingui/message-utils/generateMessageId';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'cubiland-language';
/** English texts and what they are in the language of this test. */
const POLISH = {
  '{value, plural, one {# solve} other {# solves}}':
    '{value, plural, one {# ułożenie} few {# ułożenia} many {# ułożeń} other {# ułożenia}}',
  yesterday: 'wczoraj',
};

const loadTexts = vi.fn(() =>
  Promise.resolve({
    messages: Object.fromEntries(
      Object.entries(POLISH).map(([text, translated]) => [
        generateMessageId(text),
        compileMessage(translated),
      ]),
    ),
  }),
);

/** Everything is made anew, as when the page is loaded. */
async function loadPage() {
  vi.resetModules();
  const i18n = await import('./i18n');
  await i18n.loadTexts();
  return i18n;
}

describe('the language of the page', () => {
  const reload = vi.fn();

  beforeEach(() => {
    vi.doMock('./languages', () => {
      const languages = {
        en: { name: 'English', locale: 'en-GB' },
        pl: { name: 'Polski', locale: 'pl-PL', loadTexts },
      };
      const isLanguage = (code: unknown) => code === 'en' || code === 'pl';
      return {
        isLanguage,
        languageOf: (code: 'en' | 'pl') => languages[code],
        pickLanguage: (wanted: readonly string[]) => wanted.find(isLanguage) ?? 'en',
      };
    });
    vi.stubGlobal('location', { ...window.location, reload });
  });

  afterEach(() => {
    vi.doUnmock('./languages');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  it('shows the texts, plurals, dates and numbers of the language that was chosen', async () => {
    localStorage.setItem(KEY, 'pl');
    await loadPage();
    const { countOf } = await import('@/shared/lib/countOf');
    const { formatDay, formatFullDay } = await import('@/shared/lib/formatDate');
    const { numberWord } = await import('@/shared/lib/numberWords');

    expect([1, 3, 5, 12_345].map((count) => countOf(count, 'solve'))).toEqual([
      '1 ułożenie',
      '3 ułożenia',
      '5 ułożeń',
      '12\u00a0345 ułożeń',
    ]);
    const now = new Date(2026, 11, 27, 12);
    expect(formatDay(new Date(2026, 11, 26).toISOString(), now)).toBe('wczoraj');
    expect(formatFullDay('2026-12-27T12:00:00Z')).toBe('27 grudnia 2026');
    expect(numberWord(3)).toBe('3');
    expect(document.documentElement.lang).toBe('pl');
  });

  it('is that of the browser until one is chosen', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['pl', 'en']);

    expect((await loadPage()).i18n.locale).toBe('pl');
  });

  it('is English if the texts cannot be loaded', async () => {
    localStorage.setItem(KEY, 'pl');
    loadTexts.mockRejectedValueOnce(new Error('No connection'));
    await loadPage();
    const { countOf } = await import('@/shared/lib/countOf');

    expect(countOf(2, 'solve')).toBe('2 solves');
    expect(document.documentElement.lang).toBe('en');
  });

  it('changes by loading the page again, and only to another one', async () => {
    await loadPage();
    const { changeLanguage } = await import('./language');

    changeLanguage('en');
    expect(reload).not.toHaveBeenCalled();

    changeLanguage('pl' as 'en');
    expect(localStorage.getItem(KEY)).toBe('pl');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('stays as it is where the browser stores nothing', async () => {
    await loadPage();
    const { changeLanguage } = await import('./language');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Refused', 'SecurityError');
    });

    changeLanguage('pl' as 'en');

    expect(reload).not.toHaveBeenCalled();
  });
});
