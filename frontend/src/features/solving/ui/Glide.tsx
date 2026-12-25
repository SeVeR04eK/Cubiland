import { Component, type ReactNode, type RefObject } from 'react';

import { prefersReducedMotion } from '@/shared/lib/prefersReducedMotion';

/** As --duration-transition and --easing-out. */
const MOTION = { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };

interface Place {
  x: number;
  y: number;
  /** Grows with the type size, whatever the text is. */
  height: number;
}

interface GlideProps {
  /** Whether the time has its place in the page or on a screen of its own. */
  alone: boolean;
  /** Holds one line of text, which decides where it is and how large. */
  target: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/**
 * Lets the time glide between its two places instead of jumping. It has its new
 * place at once, and a transform brings it there from where it was seen last. So
 * a glide can be turned round at any moment, and nothing waits for it.
 *
 * A class, because only a class can look at the page before React changes it.
 */
export class Glide extends Component<GlideProps> {
  private motion: Animation | undefined;

  override getSnapshotBeforeUpdate(previous: GlideProps): Place | null {
    return previous.alone === this.props.alone ? null : placeOf(this.props.target.current);
  }

  override componentDidUpdate(_: GlideProps, __: unknown, from: Place | null) {
    if (!from) return;
    this.motion?.cancel();
    const element = this.props.target.current;
    const to = placeOf(element);
    if (!element || !to || prefersReducedMotion()) return;
    this.motion = element.animate(
      [
        {
          transform:
            `translate(${from.x - to.x}px, ${from.y - to.y}px) ` +
            `scale(${from.height / to.height})`,
        },
        { transform: 'none' },
      ],
      MOTION,
    );
  }

  override render() {
    return this.props.children;
  }
}

/** Where the middle of the line is on the screen; null if nothing is drawn. */
function placeOf(element: HTMLElement | null): Place | null {
  const box = element?.firstElementChild?.getBoundingClientRect();
  if (!box?.height) return null;
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, height: box.height };
}
