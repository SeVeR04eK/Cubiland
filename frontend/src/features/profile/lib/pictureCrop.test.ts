import { describe, expect, it } from 'vitest';

import { middleOf, moved, zoomed } from './pictureCrop';

const WIDE = { width: 300, height: 100 };

describe('pictureCrop', () => {
  it('begins with the largest square in the middle', () => {
    expect(middleOf(WIDE)).toEqual({ x: 100, y: 0, side: 100 });
    expect(middleOf({ width: 100, height: 300 })).toEqual({ x: 0, y: 100, side: 100 });
  });

  it('zooms around the middle of what is shown', () => {
    const near = zoomed(WIDE, middleOf(WIDE), 2);

    expect(near).toEqual({ x: 125, y: 25, side: 50 });
    expect(zoomed(WIDE, near, 1)).toEqual(middleOf(WIDE));
  });

  it('stays inside the picture when it zooms out at the edge', () => {
    const corner = moved(WIDE, zoomed(WIDE, middleOf(WIDE), 4), 100, 100);
    expect(corner).toEqual({ x: 0, y: 0, side: 25 });

    expect(zoomed(WIDE, corner, 1)).toEqual({ x: 0, y: 0, side: 100 });
  });

  it('moves the picture with the pointer, and never past its edge', () => {
    expect(moved(WIDE, middleOf(WIDE), 0.5, 0.5)).toEqual({ x: 50, y: 0, side: 100 });
    expect(moved(WIDE, middleOf(WIDE), -9, 0)).toEqual({ x: 200, y: 0, side: 100 });
  });
});
