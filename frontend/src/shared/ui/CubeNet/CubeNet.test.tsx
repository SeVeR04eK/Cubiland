import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';

import { STICKER_COLORS } from '../stickerColors';
import { CubeNet } from './CubeNet';

describe('CubeNet', () => {
  it('shows the stickers of all six sides', () => {
    const state = cubeStateFromMoves("R U2 F' L D B2");
    const { container } = render(<CubeNet state={state} />);

    const faces = [...container.querySelectorAll('g')].map((face) =>
      // The first shape is the body behind the stickers.
      [...face.querySelectorAll('rect')].slice(1).map((sticker) => sticker.style.fill),
    );
    const colorOf = (letter: string) => {
      const sticker = document.createElement('i');
      sticker.style.fill = STICKER_COLORS[letter as 'W'];
      return sticker.style.fill;
    };
    expect(faces).toEqual(
      (['U', 'L', 'F', 'R', 'B', 'D'] as const).map((face) => [...state[face]].map(colorOf)),
    );
  });
});
