import { type RefObject, useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

/** Shows an element on the whole screen. Phones by Apple cannot do that. */
export function useFullscreen(element: RefObject<HTMLElement | null>) {
  const isFull = useSyncExternalStore(subscribe, () => Boolean(document.fullscreenElement));
  return {
    isPossible: Boolean(document.fullscreenEnabled),
    isFull,
    toggle() {
      // The browser can refuse it; then the page stays as it is.
      const change = isFull ? document.exitFullscreen() : element.current?.requestFullscreen();
      change?.catch(() => undefined);
    },
  };
}
