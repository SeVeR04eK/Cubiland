import type { Messages } from '@lingui/core';

interface LanguageOfTexts {
  /** In the language itself, so that everyone finds their own. */
  name: string;
  /** How dates and numbers are written. */
  locale: string;
  /** The translated texts. English has none, because the code holds its texts. */
  loadTexts?: () => Promise<{ messages: Messages }>;
}

/**
 * The languages that users can choose. Only a complete translation belongs here,
 * because the build fails when one of its texts is missing. README.md describes how a
 * language is added.
 */
export const LANGUAGES = {
  en: { name: 'English', locale: 'en-GB' },
} satisfies Record<string, LanguageOfTexts>;

export type Language = keyof typeof LANGUAGES;

export const LANGUAGE_CODES = Object.keys(LANGUAGES) as Language[];

export const isLanguage = (code: unknown): code is Language =>
  LANGUAGE_CODES.some((language) => language === code);

export const languageOf = (code: Language): LanguageOfTexts => LANGUAGES[code];

/** The first of the wanted languages that there is, or English. "de-AT" gets German. */
export function pickLanguage(wanted: readonly string[]): Language {
  const codes = wanted.map((tag) => tag.split('-')[0]?.toLowerCase());
  return codes.find(isLanguage) ?? 'en';
}
