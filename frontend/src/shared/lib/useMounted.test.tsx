import { act, render } from '@testing-library/react';
import { StrictMode, useLayoutEffect } from 'react';
import { describe, expect, it } from 'vitest';

import { useMounted } from './useMounted';

describe('useMounted', () => {
  let isMounted: () => boolean = () => false;
  let seenByNextPage: boolean | undefined;

  function Page() {
    const mounted = useMounted();
    useLayoutEffect(() => {
      isMounted = mounted;
    }, [mounted]);
    return null;
  }

  function NextPage() {
    useLayoutEffect(() => {
      // The first reading only: StrictMode runs the effect again later.
      seenByNextPage ??= isMounted();
    }, []);
    return null;
  }

  it('turns false in the same commit that shows the next page', () => {
    const { rerender } = render(<Page />, { wrapper: StrictMode });
    expect(isMounted()).toBe(true);

    act(() => rerender(<NextPage />));

    expect(seenByNextPage).toBe(false);
  });
});
