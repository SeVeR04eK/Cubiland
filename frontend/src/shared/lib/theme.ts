import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Whether the light parts of the pages are light or dark, as the API names it. */
export type Theme = 'DEVICE' | 'LIGHT' | 'DARK';

interface ThemeState {
  /** Remembered by this browser, so that a page does not open in the other one. */
  theme: Theme;
  /** What the user is looking at before saving it. */
  trying: Theme | undefined;
}

/** Visitors see the theme of their device. */
export const useTheme = create<ThemeState>()(
  persist((): ThemeState => ({ theme: 'DEVICE', trying: undefined }), {
    name: 'cubiland-theme',
    partialize: ({ theme }) => ({ theme }),
  }),
);

export function setTheme(theme: Theme): void {
  useTheme.setState({ theme });
}

/** Shows another theme for a while; nothing given ends it. */
export function tryTheme(trying?: Theme): void {
  useTheme.setState({ trying });
}

/**
 * Keeps the page in the theme, from before the first picture on. The styles in
 * tokens.css follow the attribute of the root element.
 */
export function followTheme(root: HTMLElement = document.documentElement): () => void {
  const device = window.matchMedia?.('(prefers-color-scheme: dark)');
  const show = () => {
    const { theme, trying = theme } = useTheme.getState();
    const isDark = trying === 'DEVICE' ? device?.matches : trying === 'DARK';
    root.dataset.theme = isDark ? 'dark' : 'light';
  };
  show();
  device?.addEventListener('change', show);
  const stop = useTheme.subscribe(show);
  return () => {
    device?.removeEventListener('change', show);
    stop();
  };
}
