import { useEffect, useState } from 'react';

import { APP_NAME } from '@/shared/lib/usePageTitle';

/** The page before takes its name away, and the next one can still have to be loaded. */
const SETTLED_MS = 100;

/**
 * Tells screen readers which page has opened. A browser does so when it loads a
 * document, but here a link only changes the content of the same one.
 */
export function PageAnnouncer() {
  const [name, setName] = useState('');

  useEffect(() => {
    let last: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function look() {
      const { title } = document;
      // Only the page at "/" may have no name of its own. Any other gets one soon.
      if (title === last || (title === APP_NAME && window.location.pathname !== '/')) return;
      const isFirst = last === undefined;
      last = title;
      // The browser has said this one itself.
      if (isFirst) return;
      setName(title);
      // If the link that led here is gone, the next Tab would begin above the page again.
      if (document.activeElement === document.body) {
        document.getElementById('page')?.focus({ preventScroll: true });
      }
    }

    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(look, SETTLED_MS);
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  return (
    <p aria-live="polite" className="visually-hidden">
      {name}
    </p>
  );
}
