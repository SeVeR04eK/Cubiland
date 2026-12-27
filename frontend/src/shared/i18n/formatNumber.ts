import { LOCALE } from './language';

const NUMBER = new Intl.NumberFormat(LOCALE);

/** For example "12,847". */
export const formatNumber = (value: number) => NUMBER.format(value);
