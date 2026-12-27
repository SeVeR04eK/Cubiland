import { language } from './language';

/**
 * A title that goes on in a sentence: "average of 12". English begins only its names
 * with a capital letter, and other languages have rules of their own.
 */
export const withinSentence = (title: string) =>
  language === 'en' ? title.charAt(0).toLowerCase() + title.slice(1) : title;
