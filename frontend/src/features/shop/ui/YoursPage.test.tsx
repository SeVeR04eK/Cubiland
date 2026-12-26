import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { useLook } from '@/shared/lib/look';

import { lookWith, renderShop, shop, stubShop } from '../test/fixtures';

const MOSS = { status: 200, body: shop(20, { MAT_MOSS: '2026-12-14T10:00:00Z' }) };

describe('YoursPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('has only what the user owns', async () => {
    stubShop({ '/shop': MOSS });
    renderShop('/shop/yours');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your timer now' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('RoundIn use'),
      expect.stringContaining('SlateIn use'),
      expect.stringContaining('MossUse Moss'),
      expect.stringContaining('ClassicIn use'),
    ]);
  });

  it('puts an item to use in place of the one before', async () => {
    stubShop({
      '/shop': MOSS,
      '/shop/items/MAT_MOSS/use': { status: 200, body: lookWith({ mat: 'MAT_MOSS' }) },
    });
    renderShop('/shop/yours');
    await userEvent.click(await screen.findByRole('button', { name: 'Use Moss' }));

    expect(await screen.findByRole('button', { name: 'Use Slate' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use Moss' })).not.toBeInTheDocument();
    expect(useLook.getState().look.mat).toBe('MAT_MOSS');
  });

  it('keeps the look when it could not be changed', async () => {
    stubShop({ '/shop': MOSS, '/shop/items/MAT_MOSS/use': { status: 500 } });
    renderShop('/shop/yours');
    await userEvent.click(await screen.findByRole('button', { name: 'Use Moss' }));

    expect(await screen.findByText('Moss could not be put to use')).toBeInTheDocument();
    await waitFor(() => expect(useLook.getState().look.mat).toBe('MAT_SLATE'));
  });
});
