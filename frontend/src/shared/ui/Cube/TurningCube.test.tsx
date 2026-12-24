import { act, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { Cube } from './Cube';
import { TurningCube, type TurningCubeHandle } from './TurningCube';

function picture(container: HTMLElement) {
  return [...container.querySelectorAll('path')].map((path) => [
    path.getAttribute('d'),
    path.getAttribute('fill'),
  ]);
}

describe('TurningCube', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the same picture as a cube that stands still, before and after a turn', () => {
    const ref = createRef<TurningCubeHandle>();
    const { container } = render(<TurningCube ref={ref} initial={{ state: SOLVED_CUBE }} />);
    expect(picture(container)).toEqual(picture(render(<Cube state={SOLVED_CUBE} />).container));

    act(() => ref.current?.turn("R U2 F'"));
    act(() => vi.advanceTimersByTime(3000));

    const turned = cubeStateFromMoves("R U2 F'");
    expect(picture(container)).toEqual(picture(render(<Cube state={turned} />).container));
  });

  it('stops when it leaves the page', () => {
    const onMove = vi.fn();
    const ref = createRef<TurningCubeHandle>();
    const { unmount } = render(
      <TurningCube ref={ref} initial={{ state: SOLVED_CUBE }} onMove={onMove} />,
    );

    act(() => ref.current?.turn('R U'));
    act(() => vi.advanceTimersByTime(100));
    unmount();
    vi.advanceTimersByTime(3000);

    expect(onMove).toHaveBeenCalledExactlyOnceWith('R');
  });

  it('goes on turning when its ground changes', () => {
    const onRest = vi.fn();
    const ref = createRef<TurningCubeHandle>();
    const cube = (ground: 'mat' | 'sheet') => (
      <TurningCube ref={ref} initial={{ state: SOLVED_CUBE }} ground={ground} onRest={onRest} />
    );
    const { container, rerender } = render(cube('mat'));

    act(() => ref.current?.turn('R U'));
    act(() => vi.advanceTimersByTime(100));
    rerender(cube('sheet'));
    act(() => vi.advanceTimersByTime(3000));

    expect(onRest).toHaveBeenCalledOnce();
    const turned = cubeStateFromMoves('R U');
    expect(picture(container)).toEqual(
      picture(render(<Cube state={turned} ground="sheet" />).container),
    );
  });
});
