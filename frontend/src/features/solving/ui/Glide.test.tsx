import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Glide } from './Glide';

/** 300 px large in the page, and 420 px large in the middle of the screen. */
const IN_PAGE = new DOMRect(400, 300, 200, 100);
const ON_SCREEN = new DOMRect(500, 200, 400, 200);

function Clock({ alone }: { alone: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  return (
    <Glide alone={alone} target={ref}>
      <p ref={ref}>
        <span data-alone={alone}>12.45</span>
      </p>
    </Glide>
  );
}

describe('Glide', () => {
  const cancel = vi.fn();
  const animate = vi.fn(() => ({ cancel }) as unknown as Animation);

  beforeEach(() => {
    vi.clearAllMocks();
    HTMLElement.prototype.animate = animate;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.dataset.alone === 'true' ? ON_SCREEN : IN_PAGE;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  });

  it('brings the time from the place where it was seen last', () => {
    const { rerender } = render(<Clock alone={false} />);
    expect(animate).not.toHaveBeenCalled();

    rerender(<Clock alone />);

    expect(animate).toHaveBeenCalledExactlyOnceWith(
      [{ transform: 'translate(-200px, 50px) scale(0.5)' }, { transform: 'none' }],
      expect.objectContaining({ duration: 200 }),
    );
  });

  it('turns round on its way, and stays where it is otherwise', () => {
    const { rerender } = render(<Clock alone={false} />);
    rerender(<Clock alone />);
    rerender(<Clock alone />);
    expect(animate).toHaveBeenCalledOnce();

    rerender(<Clock alone={false} />);

    expect(cancel).toHaveBeenCalledOnce();
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: 'translate(200px, -50px) scale(2)' }, { transform: 'none' }],
      expect.anything(),
    );
  });

  it('does not move with Reduced Motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { rerender } = render(<Clock alone={false} />);

    rerender(<Clock alone />);

    expect(animate).not.toHaveBeenCalled();
  });
});
