import { createContext } from 'react';

/** The right end of the phone's top bar, for the page that wants to use it. */
export const TopBarEndContext = createContext<HTMLElement | null>(null);
