import { type ReactNode, useContext } from 'react';
import { createPortal } from 'react-dom';

import { TopBarEndContext } from './topBarEndContext';

/**
 * Puts a short text at the right end of the top bar of a phone, such as "3 of
 * 9" in a lesson. A larger screen has no such place, so the page shows it too.
 */
export function TopBarEnd({ children }: { children: ReactNode }) {
  const end = useContext(TopBarEndContext);
  return end && createPortal(children, end);
}
