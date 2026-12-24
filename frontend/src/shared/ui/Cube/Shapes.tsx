import { BODY_STROKE, type Shape } from './geometry';

/** Paths for the pieces of a cube, in the order in which they cover each other. */
export function Shapes({ shapes }: { shapes: readonly Shape[] }) {
  return shapes.map(({ key, d, fill, outlined }) => (
    <path
      key={key}
      d={d}
      fill={fill}
      stroke={outlined ? fill : undefined}
      strokeWidth={BODY_STROKE}
      strokeLinejoin="round"
    />
  ));
}
