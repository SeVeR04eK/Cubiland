import { selectOrdinal } from '@lingui/core/macro';

/** "1st", "22nd", "113th". */
export const ordinal = (number: number) =>
  selectOrdinal(number, { one: '#st', two: '#nd', few: '#rd', other: '#th' });
