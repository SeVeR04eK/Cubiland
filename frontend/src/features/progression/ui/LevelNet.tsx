import type { CubeState } from '@/shared/lib/cubeState';
import { StickerFaceShapes } from '@/shared/ui';

import type { Achievements } from '../api/achievementsApi';
import { faceOf, stickersOf } from '../lib/levels';

/** A face is 100 wide, and the gap between two is wider than between stickers. */
const STEP = 109;
const PLACES: Record<keyof CubeState, readonly [column: number, row: number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

/** The unfolded cube of the user, with the stickers that their stars have placed. */
export function LevelNet({ stars, levels, className }: Achievements & { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${3 * STEP + 100} ${2 * STEP + 100}`}
      aria-hidden="true"
      className={className}
    >
      {levels.map((level) => {
        const { face, color } = faceOf(level);
        const count = stickersOf(level, stars);
        const [column, row] = PLACES[face];
        return (
          <g key={face} transform={`translate(${column * STEP} ${row * STEP})`}>
            <StickerFaceShapes
              colors={Array.from({ length: 9 }, (_, index) =>
                index < count ? color : 'var(--mat-control)',
              )}
            />
          </g>
        );
      })}
    </svg>
  );
}
