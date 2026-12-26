const RULES = new Intl.PluralRules('en-GB', { type: 'ordinal' });
const ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' };

/** "1st", "22nd", "113th". */
export const ordinal = (number: number) =>
  `${number.toLocaleString('en-GB')}${ENDINGS[RULES.select(number)] ?? 'th'}`;
