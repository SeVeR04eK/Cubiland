import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import type { CoinHistory } from '../api/shopApi';
import { renderShop, stubShop } from '../test/fixtures';

const HISTORY: CoinHistory = {
  coins: 120,
  items: [
    {
      source: 'CHALLENGE',
      reference: '2026-12-21 DRILLS',
      amount: 20,
      balance: 120,
      happened_at: '2026-12-22T19:14:00',
    },
    {
      source: 'ACHIEVEMENT',
      reference: 'SUB_60',
      amount: 100,
      balance: 100,
      happened_at: '2026-12-15T19:14:00',
    },
    {
      source: 'PURCHASE',
      reference: 'MAT_MOSS',
      amount: -40,
      balance: 0,
      happened_at: '2026-12-14T10:00:00',
    },
    {
      source: 'LESSON',
      reference: 'cross',
      amount: 20,
      balance: 40,
      happened_at: '2026-12-12T10:00:00',
    },
  ],
};

describe('CoinsPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('says where every coin came from and went', async () => {
    stubShop({ '/shop/coins': { status: 200, body: HISTORY } });
    renderShop('/profile/coins');

    expect(await screen.findByText('White cross')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Many drillsWeekly challenge22 December+20balance 120',
      'Sub 60Achievement15 December+100balance 100',
      'MossBought in the shop14 December−40balance 0',
      'White crossLesson finished12 December+20balance 40',
    ]);
    expect(screen.getByRole('link', { name: 'Open the shop' })).toHaveAttribute('href', '/shop');
  });

  it('says how to earn the first ones', async () => {
    stubShop({ '/shop/coins': { status: 200, body: { coins: 0, items: [] } } });
    renderShop('/profile/coins');

    expect(await screen.findByText(/^Nothing yet/)).toBeInTheDocument();
  });

  it('can be loaded again', async () => {
    const { answers } = stubShop({ '/shop/coins': { status: 500 } });
    renderShop('/profile/coins');
    const again = await screen.findByRole('button', { name: 'load them again' });
    answers['/shop/coins'] = { status: 200, body: HISTORY };
    await userEvent.click(again);

    expect(await screen.findByText('Moss')).toBeInTheDocument();
  });
});
