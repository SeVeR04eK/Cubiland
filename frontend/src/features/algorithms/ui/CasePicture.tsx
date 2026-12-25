import { memo } from 'react';

import { cx } from '@/shared/lib/cx';

import type { Algorithm } from '../lib/algorithms';
import { type Arrow, type LastLayer, lastLayerOf } from '../lib/lastLayer';
import styles from './CasePicture.module.css';

/** The proportions of the design, where the picture is 82 wide. */
const STICKER = { first: 9, step: 22, size: 20, radius: 3.4 };
const SIDE = { first: 10, length: 18, thickness: 5, radius: 2, far: 77 };

const COLORS: Record<string, string> = {
  Y: '#ffd21f',
  G: '#15a85b',
  B: '#237af8',
  R: '#e3342b',
  O: '#ff7f1f',
};
const PLAIN = '#c9cdd5';

function roundedRect(x: number, y: number, width: number, height: number, radius: number): string {
  const corner = `a${radius} ${radius} 0 0 1`;
  const [across, down] = [width - 2 * radius, height - 2 * radius];
  return (
    `M${x + radius} ${y}h${across}${corner} ${radius} ${radius}v${down}${corner} -${radius} ${radius}` +
    `h-${across}${corner} -${radius} -${radius}v-${down}${corner} ${radius} -${radius}z`
  );
}

/** From the middle of one sticker to that of another, with a head where a piece arrives. */
function arrowPath({ from, to, isSwap }: Arrow): string {
  const middle = (place: number) => STICKER.first + place * STICKER.step + STICKER.size / 2;
  const [startX, startY] = [middle(from % 3), middle(Math.floor(from / 3))];
  const [endX, endY] = [middle(to % 3), middle(Math.floor(to / 3))];
  const length = Math.hypot(endX - startX, endY - startY);
  // Along the arrow and to its side.
  const [alongX, alongY] = [(endX - startX) / length, (endY - startY) / length];
  const at = (along: number, side: number) =>
    `${(startX + alongX * along - alongY * side).toFixed(2)} ${(startY + alongY * along + alongX * side).toFixed(2)}`;

  const [tail, tip] = [1.5, length - 1.5];
  const shaft = 1.15;
  const head = { length: 6.4, half: 4.1 };
  const headAt = (point: number, back: number) => [
    at(back, shaft),
    at(back, head.half),
    at(point, 0),
    at(back, -head.half),
    at(back, -shaft),
  ];
  const points = [
    ...headAt(tip, tip - head.length),
    ...(isSwap ? headAt(tail, tail + head.length).reverse() : [at(tail, -shaft), at(tail, shaft)]),
  ];
  return `M${points.join('L')}z`;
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

export interface CasePictureProps {
  algorithm: Algorithm;
  /** Marks the case that is open beside the pictures. */
  chosen?: boolean;
}

/** The last layer from above, as the case looks before its algorithm. */
export const CasePicture = memo(function CasePicture({ algorithm, chosen }: CasePictureProps) {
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
