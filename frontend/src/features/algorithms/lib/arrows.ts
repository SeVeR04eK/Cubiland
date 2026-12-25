import type { Arrow } from './lastLayer';

/** In stickers: where an arrow begins and ends, how thick it is, and its head. */
const INSET = 0.068;
const SHAFT = 0.052;
const HEAD = { length: 0.29, half: 0.186 };

/**
 * The outline of an arrow from the middle of one sticker to that of another,
 * with a head where a piece arrives. Its points are counted in stickers from the
 * middle of the top: to the right, and to the front.
 */
export function arrowOutline({ from, to, isSwap }: Arrow): [x: number, y: number][] {
  const middle = (place: number) => [(place % 3) - 1, Math.floor(place / 3) - 1] as const;
  const [startX, startY] = middle(from);
  const [endX, endY] = middle(to);
  const length = Math.hypot(endX - startX, endY - startY);
  // Along the arrow and to its side.
  const [alongX, alongY] = [(endX - startX) / length, (endY - startY) / length];
  const at = (along: number, side: number): [number, number] => [
    startX + alongX * along - alongY * side,
    startY + alongY * along + alongX * side,
  ];

  const [tail, tip] = [INSET, length - INSET];
  const headAt = (point: number, back: number) => [
    at(back, SHAFT),
    at(back, HEAD.half),
    at(point, 0),
    at(back, -HEAD.half),
    at(back, -SHAFT),
  ];
  return [
    ...headAt(tip, tip - HEAD.length),
    ...(isSwap ? headAt(tail, tail + HEAD.length).reverse() : [at(tail, -SHAFT), at(tail, SHAFT)]),
  ];
}
