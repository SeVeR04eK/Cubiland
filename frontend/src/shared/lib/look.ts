import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** An item of the shop in use for each part, by the name that the API gives it. */
export interface Look {
  digits: string;
  mat: string;
  stickers: string;
}

export type LookPart = keyof Look;

/** What everyone begins with, and what visitors see. */
export const FIRST_LOOK: Look = {
  digits: 'DIGITS_ROUND',
  mat: 'MAT_SLATE',
  stickers: 'STICKERS_CLASSIC',
};

interface LookState {
  /** Remembered by this browser, so that a page does not open in another colour. */
  look: Look;
  /** What the user only tries on, in place of what is in use. */
  trying: Partial<Look>;
}

/**
 * How the times, the dark ground and the cubes look. The styles in looks.css
 * follow the attributes of the root element, so no component has to know it.
 */
export const useLook = create<LookState>()(
  persist((): LookState => ({ look: FIRST_LOOK, trying: {} }), {
    name: 'cubiland-look',
    partialize: ({ look }) => ({ look }),
  }),
);

export function setLook(look: Look): void {
  useLook.setState({ look });
}

/** Shows something else for a while; nothing given ends it. */
export function tryLook(trying: Partial<Look>): void {
  useLook.setState({ trying });
}

/** Keeps the page in the look, from before the first picture on. */
export function followLook(root: HTMLElement = document.documentElement): () => void {
  const show = ({ look, trying }: LookState) => {
    Object.assign(root.dataset, look, trying);
    // The bar of a phone's browser around the page.
    const ground = getComputedStyle(root).getPropertyValue('--mat-ground').trim();
    if (ground) {
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground);
    }
  };
  show(useLook.getState());
  return useLook.subscribe(show);
}
