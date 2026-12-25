import { useEffect } from 'react';

const APP_NAME = 'Cubiland';

/** Names the page in the browser tab and the history. Without a title, only the app is named. */
export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
