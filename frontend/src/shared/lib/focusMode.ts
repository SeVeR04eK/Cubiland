import { create } from 'zustand';

/**
 * Whether the page asks for the whole screen, as the timer does during a
 * solve. The layouts then hide the navigation.
 */
export const useFocusMode = create<{ active: boolean }>()(() => ({ active: false }));
