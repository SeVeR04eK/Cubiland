import { useEffect, useEffectEvent } from 'react';

/** Gives the answer with the number of the key: 1 is the first. */
export function useAnswerKeys(count: number, onAnswer: (index: number) => void): void {
  const answer = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const index = ['1', '2', '3', '4'].indexOf(event.key);
    if (index === -1 || index >= count) return;
    event.preventDefault();
    onAnswer(index);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => answer(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
