import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { useLook } from '@/shared/lib/look';

import { renderShop, stubShop } from '../test/fixtures';

describe('TryOut', () => {
  beforeEach(() => {
    setAuthState('authenticated');
    stubShop();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows the page with an item, and leads back to it', async () => {
    renderShop('/timer?try=MAT_NIGHT');

    expect(screen.getByText(/^Trying the Night mat/)).toBeInTheDocument();
    expect(useLook.getState()).toMatchObject({
      look: { mat: 'MAT_SLATE' },
      trying: { mat: 'MAT_NIGHT' },
    });
    await userEvent.click(screen.getByRole('link', { name: 'Back to the shop' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Night mat' })).toBeInTheDocument();
  });

  it('ends when the page is left', async () => {
    const router = renderShop('/timer?try=MAT_NIGHT');
    await router.navigate('/profile/coins');

    await waitFor(() => expect(useLook.getState().trying).toEqual({}));
  });

  it.each(['/timer', '/timer?try=MAT_GOLD'])('is not there at %s', (path) => {
    renderShop(path);

    expect(screen.queryByText(/^Trying/)).not.toBeInTheDocument();
    expect(useLook.getState().trying).toEqual({});
  });
});
