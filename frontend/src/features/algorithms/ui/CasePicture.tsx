import { memo } from 'react';

import type { CubeState } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { Cube, STICKER_COLORS } from '@/shared/ui';

import type { Algorithm } from '../lib/algorithms';
import { arrowOutline } from '../lib/arrows';
import {
  type Arrow,
  drawnCubeOf,
  type LastLayer,
  lastLayerIn,
  lastLayerOf,
} from '../lib/lastLayer';
import styles from './CasePicture.module.css';

/** The proportions of the design, where the picture is 82 wide. */
const STICKER = { first: 9, step: 22, size: 20, radius: 3.4 };
const SIDE = { first: 10, length: 18, thickness: 5, radius: 2, far: 77 };

const COLORS: Record<string, string> = STICKER_COLORS;
const PLAIN = 'var(--plain-sticker)';

function roundedRect(x: number, y: number, width: number, height: number, radius: number): string {
  const corner = `a${radius} ${radius} 0 0 1`;
  const [across, down] = [width - 2 * radius, height - 2 * radius];
  return (
    `M${x + radius} ${y}h${across}${corner} ${radius} ${radius}v${down}${corner} -${radius} ${radius}` +
    `h-${across}${corner} -${radius} -${radius}v-${down}${corner} ${radius} -${radius}z`
  );
}

/** The middle of the picture, from which the outline of an arrow is counted. */
const MIDDLE = STICKER.first + STICKER.step + STICKER.size / 2;

function arrowPath(arrow: Arrow): string {
  const place = (stickers: number) => (MIDDLE + stickers * STICKER.step).toFixed(2);
  return `M${arrowOutline(arrow)
    .map(([x, y]) => `${place(x)} ${place(y)}`)
    .join('L')}z`;
}

interface PictureProps {
  layer: LastLayer;
  /** Shows only the yellow stickers beside the top. */
  onlyYellow?: boolean;
  chosen?: boolean;
}

function Picture({ layer, onlyYellow = false, chosen = false }: PictureProps) {
  const { top, back, front, left, right, arrows } = layer;
  const paths = new Map<string, string>();
  const add = (color: string, path: string) => paths.set(color, (paths.get(color) ?? '') + path);

  [...top].forEach((color, place) => {
    const { first, step, size, radius } = STICKER;
    const [x, y] = [first + (place % 3) * step, first + Math.floor(place / 3) * step];
    add(color === 'Y' ? COLORS.Y! : PLAIN, roundedRect(x, y, size, size, radius));
  });
  const addSide = (stickers: string, isRow: boolean, far: number) =>
    [...stickers].forEach((color, place) => {
      if (onlyYellow && color !== 'Y') return;
      const { first, length, thickness, radius } = SIDE;
      const along = first + place * STICKER.step;
      add(
        COLORS[color] ?? PLAIN,
        isRow
          ? roundedRect(along, far, length, thickness, radius)
          : roundedRect(far, along, thickness, length, radius),
      );
    });
  addSide(back, true, 0);
  addSide(front, true, SIDE.far);
  addSide(left, false, 0);
  addSide(right, false, SIDE.far);

  return (
    <svg viewBox="0 0 82 82" aria-hidden="true">
      <rect
        x={6.5}
        y={6.5}
        width={69}
        height={69}
        rx={5}
        className={cx(styles.body, chosen && styles.chosen)}
      />
      {[...paths].map(([color, path]) => (
        <path key={color} d={path} fill={color} />
      ))}
      {arrows.length > 0 && <path d={arrows.map(arrowPath).join('')} fill="#15171b" />}
    </svg>
  );
}

interface CubePictureProps {
  cube: CubeState;
  /** What the user does next. */
  moves: string;
  /** Shows the last layer from above. Otherwise the front, the right and the top are seen. */
  fromAbove?: boolean;
  chosen?: boolean;
}

/** A cube in the way the pictures of the cases show it. */
export function CubePicture({ cube, moves, fromAbove = false, chosen }: CubePictureProps) {
  if (fromAbove) {
    const layer = lastLayerIn(cube, moves);
    return <Picture layer={layer} onlyYellow={/[^Y]/.test(layer.top)} chosen={chosen} />;
  }
  return (
    <Cube
      state={cube}
      // Also on a light ground: beside light grey pieces, the white sticker is hard to see.
      ground="mat"
      className={cx(styles.cube, chosen && styles.chosenCube)}
    />
  );
}

export interface CasePictureProps {
  algorithm: Algorithm;
  /** Marks the case that is open beside the pictures. */
  chosen?: boolean;
}

/**
 * How the case looks before its algorithm: the last layer from above, or for F2L
 * the cube with the slot in the middle.
 */
export const CasePicture = memo(function CasePicture({ algorithm, chosen }: CasePictureProps) {
  if (algorithm.set === 'F2L') {
    return <CubePicture cube={drawnCubeOf(algorithm)} moves={algorithm.moves} chosen={chosen} />;
  }
  // Until the top is yellow, only yellow stickers matter.
  return (
    <Picture layer={lastLayerOf(algorithm)} onlyYellow={algorithm.set === 'OLL'} chosen={chosen} />
  );
});

const NO_SIDE = 'XXX';
const NO_CASE: LastLayer = {
  top: NO_SIDE.repeat(3),
  back: NO_SIDE,
  front: NO_SIDE,
  left: NO_SIDE,
  right: NO_SIDE,
  arrows: [],
};

/** A last layer without colours, where there is no case to show. */
export function EmptyCasePicture() {
  return <Picture layer={NO_CASE} />;
}
