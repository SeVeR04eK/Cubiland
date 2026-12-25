import { useEffect, useEffectEvent } from 'react';

/**
 * Listens to single keys, wherever the focus is, and tells which one of them it
 * was. The spacebar still presses the button or opens the link that has the focus.
 */
export function useKeys(keys: readonly string[], onKey: (index: number) => void): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const index = keys.indexOf(event.key);
    if (index === -1) return;
    if (event.key === ' ' && (event.target as Element).closest?.('button, a')) return;
    event.preventDefault();
    onKey(index);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
