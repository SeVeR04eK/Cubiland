import { numberWordCapital } from '@/shared/lib/numberWords';

import type { PlanPrice } from '../api/premiumApi';

/** Such as "4.99 €". */
export function formatPrice({ amount, currency }: Pick<PlanPrice, 'amount' | 'currency'>): string {
  const value = (amount / 100).toLocaleString('en-GB', { minimumFractionDigits: 2 });
  return `${value} ${currency === 'EUR' ? '€' : currency}`;
}

/** What a year costs less than twelve single months, if it does. */
export function savingOf(monthly: PlanPrice, yearly: PlanPrice): string | undefined {
  const saved = 12 * monthly.amount - yearly.amount;
  if (saved <= 0 || monthly.currency !== yearly.currency) return undefined;
  const months = saved / monthly.amount;
  if (!Number.isInteger(months)) {
    return `${formatPrice({ ...yearly, amount: saved })} less than paying monthly`;
  }
  return months === 1
    ? 'One month less than paying monthly'
    : `${numberWordCapital(months)} months less than paying monthly`;
}
