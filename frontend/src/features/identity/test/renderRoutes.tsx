import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, type InitialEntry, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { type Feature, featuresQuery } from '@/services/features';
import { Toaster } from '@/shared/ui';

/**
 * Renders routes in a memory router, with the Toaster mounted as in App. Every part
 * that a setting switches on is off, other than those that are named.
 */
export function renderRoutes(
  routes: RouteObject[],
  initialEntry: InitialEntry,
  ...features: Feature[]
) {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(featuresQuery().queryKey, {
    chat: features.includes('chat'),
    premium: features.includes('premium'),
    google_sign_in: features.includes('google_sign_in'),
    bluetooth: features.includes('bluetooth'),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return router;
}
