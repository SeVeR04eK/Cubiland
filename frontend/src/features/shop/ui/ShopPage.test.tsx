import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { useLook } from '@/shared/lib/look';

import { lookWith, renderShop, shop, stubShop } from '../test/fixtures';

const chosen = (name: string) => screen.findByRole('heading', { level: 1, name });
const dialog = () => within(screen.getByRole('dialog'));

describe('ShopPage', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the coins, and of every item whether the user has it or what it costs', async () => {
    stubShop({ '/shop': { status: 200, body: shop(120, { MAT_MOSS: '2026-12-14T10:00:00Z' }) } });
    renderShop();

    await chosen('Sticker digits');
    expect(screen.getByText('120 coins')).toBeInTheDocument();
    for (const name of [
      'Round In use',
      'Segments 80 coins',
      'Moss Yours',
      'Plum Not on sale',
      'Bright 150 coins',
    ]) {
      expect(screen.getByRole('link', { name })).toBeVisible();
    }
  });

  it('shows the page itself with the chosen item, until the user leaves', async () => {
    stubShop();
    const router = renderShop();
    await chosen('Sticker digits');
    expect(useLook.getState().trying).toEqual({ digits: 'DIGITS_STICKERS' });

    await userEvent.click(screen.getByRole('link', { name: /^Brick/ }));

    await chosen('Brick mat');
    expect(screen.getByRole('link', { name: /^Brick/ })).toHaveAttribute('aria-current', 'true');
    expect(useLook.getState().trying).toEqual({ mat: 'MAT_BRICK' });
    expect(screen.getByRole('link', { name: /^Try it/ })).toHaveAttribute(
      'href',
      '/timer?try=MAT_BRICK',
    );

    await router.navigate('/profile/coins');
    await waitFor(() => expect(useLook.getState().trying).toEqual({}));
  });

  it('asks before it spends coins, and then offers to use the item', async () => {
    const { requests } = stubShop({
      '/shop/items/DIGITS_STICKERS/buy': {
        status: 200,
        body: shop(60, { DIGITS_STICKERS: '2026-12-26T10:00:00Z' }),
      },
      '/shop/items/DIGITS_STICKERS/use': {
        status: 200,
        body: lookWith({ digits: 'DIGITS_STICKERS' }),
      },
    });
    renderShop();
    await userEvent.click(await screen.findByRole('button', { name: 'Buy for 60 coins' }));

    expect(dialog().getByRole('heading', { name: 'Buy Sticker digits?' })).toBeInTheDocument();
    expect(
      dialog().getByText('They cost 60 coins. You have 120, so 60 are left.'),
    ).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: 'Not now' }));
    expect(requests).not.toContain('POST /shop/items/DIGITS_STICKERS/buy');

    await userEvent.click(screen.getByRole('button', { name: 'Buy for 60 coins' }));
    await userEvent.click(dialog().getByRole('button', { name: 'Buy for 60 coins' }));

    expect(await screen.findByText('Sticker digits are yours')).toBeInTheDocument();
    expect(screen.getByText('60 coins')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use Sticker digits' }));

    expect(await screen.findByText('You use it now.')).toBeInTheDocument();
    expect(useLook.getState().look.digits).toBe('DIGITS_STICKERS');
    expect(screen.getByRole('link', { name: /^Round/ })).toHaveTextContent('Yours');
  });

  it('says how many lessons bring the missing coins, and leads to the next one', async () => {
    stubShop({}, { completed: ['notation'] });
    renderShop('/shop?item=STICKERS_BRIGHT');
    await userEvent.click(await screen.findByRole('button', { name: 'Buy for 150 coins' }));

    expect(dialog().getByRole('heading', { name: '30 coins short' })).toBeInTheDocument();
    expect(
      await dialog().findByText(
        /costs 150 coins and you have 120. Two finished lessons are enough/,
      ),
    ).toBeInTheDocument();
    expect(dialog().getByRole('link', { name: 'Go to lesson 2' })).toHaveAttribute(
      'href',
      '/courses/course-1/lessons/cross',
    );
  });

  it('leads to the achievements when the lessons that are left are too few', async () => {
    stubShop({}, { completed: ['notation', 'cross'] });
    renderShop('/shop?item=STICKERS_BRIGHT');
    await userEvent.click(await screen.findByRole('button', { name: 'Buy for 150 coins' }));

    expect(dialog().getByText(/Achievements bring coins/)).toBeInTheDocument();
    expect(dialog().getByRole('link', { name: 'See your next achievements' })).toHaveAttribute(
      'href',
      '/profile',
    );
  });

  it('says so when the item was bought in another tab', async () => {
    const { answers } = stubShop({ '/shop/items/MAT_MOSS/buy': { status: 409 } });
    renderShop('/shop?item=MAT_MOSS');
    await userEvent.click(await screen.findByRole('button', { name: 'Buy for 40 coins' }));
    answers['/shop'] = { status: 200, body: shop(80, { MAT_MOSS: '2026-12-14T10:00:00Z' }) };
    await userEvent.click(dialog().getByRole('button', { name: 'Buy for 40 coins' }));

    expect(
      await dialog().findByRole('heading', { name: 'Moss is already yours' }),
    ).toBeInTheDocument();
    expect(dialog().getByText('You bought it on 14 December.')).toBeInTheDocument();
    expect(dialog().getByRole('button', { name: 'Use Moss' })).toBeInTheDocument();
  });

  it('keeps the coins when the purchase fails', async () => {
    stubShop({ '/shop/items/MAT_MOSS/buy': 'network-error' });
    renderShop('/shop?item=MAT_MOSS');
    await userEvent.click(await screen.findByRole('button', { name: 'Buy for 40 coins' }));
    await userEvent.click(dialog().getByRole('button', { name: 'Buy for 40 coins' }));

    expect(
      await dialog().findByText('Nothing was bought. Try again in a moment.'),
    ).toBeInTheDocument();
    expect(screen.getByText('120 coins')).toBeInTheDocument();
  });

  it('does not sell what is not on sale', async () => {
    stubShop();
    renderShop('/shop?item=MAT_PLUM');

    await chosen('Plum mat');
    expect(screen.getByText('Not on sale at the moment.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Buy/ })).not.toBeInTheDocument();
  });

  it('opens with the first offer when the address names no item', async () => {
    stubShop();
    renderShop('/shop?item=MAT_GOLD');

    await chosen('Sticker digits');
  });

  it('can be loaded again', async () => {
    const { answers } = stubShop({ '/shop': { status: 500 } });
    renderShop();
    const again = await screen.findByRole('button', { name: 'Load it again' });
    answers['/shop'] = { status: 200, body: shop(120) };
    await userEvent.click(again);

    await chosen('Sticker digits');
  });
});
