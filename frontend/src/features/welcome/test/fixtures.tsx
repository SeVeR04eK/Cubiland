import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { createTestClient } from '@/features/solving/test/fixtures';

import { FirstStepPage } from '../ui/FirstStepPage';
import { StartingPointPage } from '../ui/StartingPointPage';

/** The pages of this feature, with a stand-in for every page that they lead to. */
export function renderWelcome(path = '/welcome') {
  const router = createMemoryRouter(
    [
      { path: '/welcome', element: <StartingPointPage /> },
      { path: '/welcome/:answer', element: <FirstStepPage /> },
      { path: '*', element: <p>Another page</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={createTestClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
