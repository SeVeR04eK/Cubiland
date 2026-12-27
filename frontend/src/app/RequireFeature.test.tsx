import { QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import { RequireFeature } from './RequireFeature';

function openPage(premium: boolean) {
  stubApi({ '/features': { status: 200, body: { chat: false, premium } } });
  renderRoutes(
    [
      {
        element: (
          <QueryClientProvider client={createTestClient()}>
            <RequireFeature name="premium" />
          </QueryClientProvider>
        ),
        children: [{ path: '/premium', element: <p>Plans</p> }],
      },
    ],
    '/premium',
  );
}

describe('RequireFeature', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the page once the part is on', async () => {
    openPage(true);

    expect(await screen.findByText('Plans')).toBeInTheDocument();
  });

  it('says that there is no such page while it is off', async () => {
    openPage(false);

    expect(
      await screen.findByRole('heading', { name: 'This piece does not belong here' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Plans')).not.toBeInTheDocument();
  });
});
