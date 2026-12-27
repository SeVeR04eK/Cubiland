import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import type { Subscription } from '../api/premiumApi';

export const subscription: Subscription = {
  plan: 'YEARLY',
  period_ends_at: '2027-12-26T12:00:00Z',
  is_cancelled: false,
  is_past_due: false,
};

const ok = (body: unknown) => ({ status: 200, body });

/** The answers of a server with Premium, for this subscription. */
export const premiumAnswers = (own: Subscription | null) => ({
  '/features': ok({ chat: false, premium: true }),
  '/premium/me': ok({ subscription: own }),
  '/premium/me?paid=true': ok({ subscription: own }),
  '/premium/plans': ok({
    items: [
      { plan: 'MONTHLY', amount: 499, currency: 'EUR' },
      { plan: 'YEARLY', amount: 4990, currency: 'EUR' },
    ],
  }),
});

export function renderPremium(
  page: ReactNode,
  address: string,
  answers: Parameters<typeof stubApi>[0],
) {
  const api = stubApi(answers);
  const path = address.replace(/\?.*/, '');
  const router = renderRoutes(
    [
      {
        path,
        element: <QueryClientProvider client={createTestClient()}>{page}</QueryClientProvider>,
      },
    ],
    address,
  );
  return { ...api, router };
}
