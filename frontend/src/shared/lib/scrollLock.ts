let locks = 0;

/**
 * Stops the page from scrolling, and returns a function that lets it scroll
 * again. The place of the scrollbar stays reserved, so the page does not move.
 */
export function lockScroll(): () => void {
  const root = document.documentElement;
  if (locks === 0) {
    const hasScrollbar = window.innerWidth > root.clientWidth;
    root.style.overflow = 'hidden';
    root.style.scrollbarGutter = hasScrollbar ? 'stable' : '';
  }
  locks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks -= 1;
    if (locks > 0) return;
    root.style.overflow = '';
    root.style.scrollbarGutter = '';
  };
}
