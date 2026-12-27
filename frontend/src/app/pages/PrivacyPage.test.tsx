import { QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { stubApi } from '@/features/learning/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import { PrivacyPage } from './PrivacyPage';

const MESSAGES = 'What happens with my messages in the chat?';

const PAYING = 'What happens when I pay for Premium?';

function openPage(features: { chat: boolean; premium: boolean }) {
  stubApi({ '/features': { status: 200, body: features } });
  renderRoutes(
    [
      {
        path: '/privacy',
        element: (
          <QueryClientProvider client={createTestClient()}>
            <PrivacyPage />
          </QueryClientProvider>
        ),
      },
    ],
    '/privacy',
  );
}

describe('PrivacyPage', () => {
  it('says what happens with the messages while there is a chat', async () => {
    openPage({ chat: true, premium: false });

    expect(await screen.findByText(MESSAGES)).toBeVisible();
    expect(screen.queryByText(PAYING)).not.toBeInTheDocument();
  });

  it('says what Stripe gets while Premium can be bought', async () => {
    openPage({ chat: false, premium: true });

    expect(await screen.findByText(PAYING)).toBeVisible();
    expect(screen.queryByText(MESSAGES)).not.toBeInTheDocument();
  });

  it('does not mention a chat that is switched off', async () => {
    openPage({ chat: false, premium: false });

    expect(await screen.findByText('What do others see of me?')).toBeVisible();
    expect(screen.queryByText(MESSAGES)).not.toBeInTheDocument();
  });
});
