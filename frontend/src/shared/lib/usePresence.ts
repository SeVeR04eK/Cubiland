import { type RefObject, useEffect, useRef, useState } from 'react';

export interface Presence<Element extends HTMLElement> {
  ref: RefObject<Element | null>;
  /** Whether the element is still on the page, which includes its way out. */
  present: boolean;
  /** Put it on the element as data-state, so that CSS can move it out. */
  state: 'open' | 'closed';
}

/**
 * Keeps an element on the page until its closing transition is over. Opening it
 * again on its way out turns the transition around from where it is. onGone is
 * called once it has left.
 */
export function usePresence<Element extends HTMLElement>(
  open: boolean,
  onGone?: () => void,
): Presence<Element> {
  const ref = useRef<Element>(null);
  const onGoneRef = useRef(onGone);
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);

  useEffect(() => {
    onGoneRef.current = onGone;
  });

  useEffect(() => {
    if (open || !present) return;
    let cancelled = false;
    // Reading the animations applies the new styles first, so the transitions
    // that they start are in the list.
    // An endless animation, such as that of a loading shape, is not waited for.
    const animations = (ref.current?.getAnimations?.({ subtree: true }) ?? []).filter(
      (animation) => animation instanceof CSSTransition,
    );
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (cancelled) return;
      setPresent(false);
      onGoneRef.current?.();
    });
    return () => {
      cancelled = true;
    };
  }, [open, present]);

  return { ref, present: open || present, state: open ? 'open' : 'closed' };
}
