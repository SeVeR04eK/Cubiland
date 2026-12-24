import { useSyncExternalStore } from 'react';

/** The breakpoint of tokens.css, which a media query in a style cannot share. */
const PHONE = '(max-width: 959px)';

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia?.(PHONE);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
}

/**
 * Whether the page has the layout for a phone. Only for what a style cannot
 * do, such as a part that is a dialog there and stands on the page elsewhere.
 */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(PHONE).matches ?? false);
}
