import { type Language, isLanguage, languageOf, pickLanguage } from './languages';

const KEY = 'cubiland-language';

/** Whether the user has chosen, or the browser says it. */
function readLanguage(): Language {
  try {
    const chosen = localStorage.getItem(KEY);
    if (isLanguage(chosen)) return chosen;
  } catch {
    // Some browsers refuse the storage in private windows.
  }
  return pickLanguage(navigator.languages);
}

/**
 * The language of this page. It never changes while the page is open: texts, dates
 * and numbers may be made when a file is loaded, and would stay in the old one.
 */
export const language = readLanguage();

export const LOCALE = languageOf(language).locale;

/** Loads the page again in another language. */
export function changeLanguage(next: Language): void {
  if (next === language) return;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // The page would come back in the same language, again and again.
    return;
  }
  window.location.reload();
}
