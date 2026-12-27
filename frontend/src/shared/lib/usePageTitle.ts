import { useEffect } from 'react';

export const APP_NAME = 'Cubiland';

/** What the browser tab shows. */
export const fullTitle = (title?: string) => (title ? `${title} · ${APP_NAME}` : APP_NAME);

/** Names the page in the browser tab and the history. Without a title, only the app is named. */
export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = fullTitle(title);
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
