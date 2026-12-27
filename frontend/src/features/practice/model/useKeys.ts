import { useEffect, useEffectEvent } from 'react';

/**
 * Listens to single keys and tells which one of them it was. The spacebar still
 * presses the button or opens the link that has the focus. Other keys only count
 * while the focus is in the drill: who speaks to the computer writes them easily
 * without wanting to.
 */
export function useKeys(keys: readonly string[], onKey: (index: number) => void): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const index = keys.indexOf(event.key);
    if (index === -1) return;
    const target = event.target as Element;
    if (event.key === ' ' ? target.closest?.('button, a') : !target.closest?.('main')) return;
    event.preventDefault();
    onKey(index);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
