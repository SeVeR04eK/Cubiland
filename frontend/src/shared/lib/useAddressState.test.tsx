import { act, renderHook } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import { useAddressState } from './useAddressState';

function setup(address: string) {
  let current!: ReturnType<typeof useAddressState>;
  function Page() {
    current = useAddressState('q');
    return null;
  }
  const router = createMemoryRouter([{ path: '*', element: <Page /> }], {
    initialEntries: [address],
  });
  renderHook(() => null, { wrapper: () => <RouterProvider router={router} /> });
  return {
    router,
    value: () => current[0],
    change: (next: string) => act(async () => current[1](next)),
  };
}

describe('useAddressState', () => {
  it('begins with what the address says', () => {
    expect(setup('/list?q=sune').value()).toBe('sune');
    expect(setup('/list').value()).toBe('');
  });

  it('writes a change into the address and keeps the rest of it', async () => {
    const { router, value, change } = setup('/list?case=oll-27');

    await change("R U R'");
    expect(value()).toBe("R U R'");
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe("R U R'");
    expect(router.state.location.search).toContain('case=oll-27');

    await change('');
    expect(router.state.location.search).toBe('?case=oll-27');
  });

  it('follows the address when someone goes back', async () => {
    const { router, value, change } = setup('/list?q=T');

    await act(() => router.navigate('/other?q=T'));
    await change('sune');
    await act(() => router.navigate(-1));

    expect(value()).toBe('T');
  });

  it('follows a link to the same page without the text', async () => {
    const { router, value, change } = setup('/list');
    await change('sune');

    await act(() => router.navigate('/list'));

    expect(value()).toBe('');
  });
});
