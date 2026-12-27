import { LOCALE } from './language';

const LIST = new Intl.ListFormat(LOCALE);

/** "Ua, Ub and T", for names in a sentence. */
export const joinNames = (names: readonly string[]) => LIST.format(names);
