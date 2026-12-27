import { setupI18n } from '@lingui/core';
import { type CompiledMessage, compileMessage } from '@lingui/message-utils/compileMessage';

import { language, LOCALE } from './language';
import { languageOf } from './languages';

/** What the macros `t`, `plural` and `<Trans>` read the texts from. */
export const i18n = setupI18n({ locale: language, locales: LOCALE, messages: { [language]: {} } });

// English texts come from the code and are read at runtime, each of them once.
const compiled = new Map<string, CompiledMessage>();
i18n.setMessagesCompiler((message) => {
  const known = compiled.get(message) ?? compileMessage(message);
  compiled.set(message, known);
  return known;
});

/**
 * Has to end before any other file of the app is loaded. If the texts cannot be
 * loaded, the page is in English.
 */
export async function loadTexts(): Promise<void> {
  try {
    const texts = await languageOf(language).loadTexts?.();
    if (texts) i18n.load(language, texts.messages);
    document.documentElement.lang = language;
  } catch {
    document.documentElement.lang = 'en';
  }
}
