import { create } from 'zustand';

/**
 * The user who has seen the question since the app was loaded. The overview sends
 * them there once, so that they can also leave it without an answer.
 */
export const useAsked = create<{ userId: string | null }>(() => ({ userId: null }));
