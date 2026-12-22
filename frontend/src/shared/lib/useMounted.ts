import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Returns a function telling whether the component is still on screen, for
 * code that continues after a request: a late answer must not navigate a
 * user who has since left.
 */
export function useMounted(): () => boolean {
  const mounted = useRef(false);

  // A layout effect, because its cleanup runs in the commit that removes the
  // component; a passive one would run slightly later.
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return useCallback(() => mounted.current, []);
}
