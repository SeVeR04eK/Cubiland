import { useEffect, useRef } from 'react';

/**
 * Returns a function that takes ids of elements. As soon as the content has changed, the
 * first of them that can be used gets the focus. A button that moves with its row, or
 * that goes away with it, would lose the focus otherwise.
 */
export function useFocusAfter(content: unknown): (ids: string[]) => void {
  const wanted = useRef<string[]>([]);

  useEffect(() => {
    const elements = wanted.current.map((id) => document.getElementById(id));
    wanted.current = [];
    elements.find((element) => element && !element.matches(':disabled'))?.focus();
  }, [content]);

  return (ids) => {
    wanted.current = ids;
  };
}
