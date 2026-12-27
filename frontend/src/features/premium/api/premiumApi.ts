import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

export type Plan = 'MONTHLY' | 'YEARLY';

export interface PlanPrice {
  plan: Plan;
  /** In the smallest unit of the currency, such as cents. */
  amount: number;
  currency: string;
}

export interface Subscription {
  plan: Plan;
  /** When it ends if it is cancelled, or else is paid for again. */
  period_ends_at: string;
  is_cancelled: boolean;
  /** The last payment failed and is tried again. */
  is_past_due: boolean;
}

/** A page of the payment service, which works once. */
interface PaymentPage {
  url: string;
}

export const plansQuery = () =>
  queryOptions({
    queryKey: ['premium', 'plans'],
    queryFn: async ({ signal }) =>
      (await apiRequest<{ items: PlanPrice[] }>('/premium/plans', { signal })).items,
  });

/**
 * What the user pays for, or null without Premium. Somebody who has just paid makes
 * the server look for the payment.
 */
export const subscriptionQuery = (hasPaid = false) =>
  queryOptions({
    queryKey: ['premium', 'me'],
    queryFn: async ({ signal }) =>
      (
        await apiRequest<{ subscription: Subscription | null }>(
          hasPaid ? '/premium/me?paid=true' : '/premium/me',
          { signal },
        )
      ).subscription,
  });

export const startCheckout = (plan: Plan) =>
  apiRequest<PaymentPage>('/premium/checkout', { method: 'POST', body: { plan } });

export const openPortal = () => apiRequest<PaymentPage>('/premium/portal', { method: 'POST' });
