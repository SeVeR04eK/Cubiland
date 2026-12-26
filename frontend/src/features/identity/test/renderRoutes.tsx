import { render } from '@testing-library/react';
import { createMemoryRouter, type InitialEntry, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { Toaster } from '@/shared/ui';

/** Renders routes in a memory router, with the Toaster mounted as in App. */
export function renderRoutes(routes: RouteObject[], initialEntry: InitialEntry) {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] });
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );
  return router;
}
