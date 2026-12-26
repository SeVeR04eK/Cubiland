import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { FIRST_LOOK, setLook, useLook } from '@/shared/lib/look';

import { lookWith, stubShop } from '../test/fixtures';
import { useUserLook } from './useUserLook';

const MOSS = lookWith({ mat: 'MAT_MOSS' });

function renderLook() {
  const client = createTestClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useUserLook(), { wrapper });
}

describe('useUserLook', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes on the look of the user, and the first one when they sign out', async () => {
    stubShop({ '/shop/look': { status: 200, body: MOSS } });
    setAuthState('authenticated');
    renderLook();
    await waitFor(() => expect(useLook.getState().look).toEqual(MOSS));

    act(() => setAuthState('anonymous'));

    expect(useLook.getState().look).toEqual(FIRST_LOOK);
  });

  it('keeps what the browser remembers while the session is checked, and without an answer', async () => {
    const { requests } = stubShop({ '/shop/look': { status: 500 } });
    setAuthState('unknown');
    act(() => setLook(MOSS));
    renderLook();
    expect(requests).toEqual([]);

    act(() => setAuthState('authenticated'));

    await waitFor(() => expect(requests).toContain('GET /shop/look'));
    expect(useLook.getState().look).toEqual(MOSS);
  });
});
