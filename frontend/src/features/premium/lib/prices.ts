import { LOCALE } from '@/shared/i18n';
import { plural, t } from '@lingui/core/macro';

import { numberWordCapital } from '@/shared/lib/numberWords';

import type { PlanPrice } from '../api/premiumApi';

/** Such as "4.99 €". */
export function formatPrice({ amount, currency }: Pick<PlanPrice, 'amount' | 'currency'>): string {
  const value = (amount / 100).toLocaleString(LOCALE, { minimumFractionDigits: 2 });
  return `${value} ${currency === 'EUR' ? '€' : currency}`;
}

/** What a year costs less than twelve single months, if it does. */
export function savingOf(monthly: PlanPrice, yearly: PlanPrice): string | undefined {
  const saved = 12 * monthly.amount - yearly.amount;
  if (saved <= 0 || monthly.currency !== yearly.currency) return undefined;
  const months = saved / monthly.amount;
  if (!Number.isInteger(months)) {
    const price = formatPrice({ ...yearly, amount: saved });
    return t`${price} less than paying monthly`;
  }
  return plural(months, {
    one: `${numberWordCapital(months)} month less than paying monthly`,
    other: `${numberWordCapital(months)} months less than paying monthly`,
  });
}
