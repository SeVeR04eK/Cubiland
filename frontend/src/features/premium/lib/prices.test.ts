import { describe, expect, it } from 'vitest';

import type { PlanPrice } from '../api/premiumApi';
import { formatPrice, savingOf } from './prices';

const price = (plan: PlanPrice['plan'], amount: number, currency = 'EUR'): PlanPrice => ({
  plan,
  amount,
  currency,
});

describe('formatPrice', () => {
  it.each([
    [499, 'EUR', '4.99 €'],
    [4990, 'EUR', '49.90 €'],
    [500, 'USD', '5.00 USD'],
  ])('writes %i %s as %s', (amount, currency, expected) => {
    expect(formatPrice({ amount, currency })).toBe(expected);
  });
});

describe('savingOf', () => {
  it.each([
    [499, 4990, 'Two months less than paying monthly'],
    [500, 5500, 'One month less than paying monthly'],
    [499, 4999, '9.89 € less than paying monthly'],
    [499, 5988, undefined],
  ])('compares %i a month with %i a year', (monthly, yearly, expected) => {
    expect(savingOf(price('MONTHLY', monthly), price('YEARLY', yearly))).toBe(expected);
  });

  it('does not compare different currencies', () => {
    expect(savingOf(price('MONTHLY', 499, 'USD'), price('YEARLY', 4990))).toBeUndefined();
  });
});
