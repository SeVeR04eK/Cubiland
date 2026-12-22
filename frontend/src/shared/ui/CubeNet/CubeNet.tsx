type Face = 'U' | 'L' | 'F' | 'R' | 'B' | 'D';

/**
 * Stickers of each face, row by row, as colour initials: white, yellow, red,
 * orange, blue, green. Each face is seen unfolded, as in the net.
 */
export type CubeState = Record<Face, string>;

export interface CubeNetProps {
  state: CubeState;
  className?: string;
}

/** Column and row of each face in the unfolded net. */
const FACE_POSITIONS: Record<Face, readonly [column: number, row: number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

const COLORS: Record<string, string> = {
  W: 'var(--sticker-white)',
  Y: 'var(--sticker-yellow)',
  R: 'var(--sticker-red)',
  O: 'var(--sticker-orange)',
  B: 'var(--sticker-blue)',
  G: 'var(--sticker-green)',
};

// Proportions of the design's 302.6 × 224.4 px net.
const STICKER = 20.4;
const STICKER_STEP = 23.8;
const FACE_STEP = 78.2;

/**
 * Unfolded 3×3×3 cube. It is hidden from assistive technology, so show the
 * scramble it illustrates as text next to it.
 */
export function CubeNet({ state, className }: CubeNetProps) {
  return (
    <svg
      aria-hidden="true"
      width={302.6}
      height={224.4}
      viewBox="0 0 302.6 224.4"
      className={className}
    >
      {(Object.keys(FACE_POSITIONS) as Face[]).map((face) => {
        const [column, row] = FACE_POSITIONS[face];
        return (
          <g key={face} transform={`translate(${column * FACE_STEP} ${row * FACE_STEP})`}>
            {[...state[face]].map((color, index) => (
              <rect
                key={index}
                x={(index % 3) * STICKER_STEP}
                y={Math.floor(index / 3) * STICKER_STEP}
                width={STICKER}
                height={STICKER}
                rx={4.25}
                style={{ fill: COLORS[color] }}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
