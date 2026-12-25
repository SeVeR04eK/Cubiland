import { type CubeState, cubeStateFromMoves, invertMoves } from '@/shared/lib/cubeState';

export interface Algorithm {
  name: string;
  moves: string;
  /** The turn of the whole top layer that is left after the moves. */
  lastTurn?: string;
}

/**
 * The cases of the last layer: the 21 that put its pieces in place (PLL), and
 * the 57 that turn its top yellow (OLL). Their pictures are worked out from the
 * moves, so the two always belong together.
 */
export const ALGORITHMS: readonly Algorithm[] = [
  { name: 'Ua', moves: "M2 U M U2 M' U M2" },
  { name: 'Ub', moves: "M2 U' M U2 M' U' M2" },
  { name: 'H', moves: 'M2 U M2 U2 M2 U M2' },
  { name: 'Z', moves: "M' U M2 U M2 U M' U2 M2", lastTurn: "U'" },
  { name: 'Aa', moves: "x R' U R' D2 R U' R' D2 R2 x'" },
  { name: 'Ab', moves: "x R2 D2 R U R' D2 R U' R x'" },
  { name: 'E', moves: "x' R U' R' D R U R' D' R U R' D R U' R' D' x" },
  { name: 'T', moves: "R U R' U' R' F R2 U' R' U' R U R' F'" },
  { name: 'F', moves: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R" },
  { name: 'Ja', moves: "x R2 F R F' R U2 r' U r U2 x'" },
  { name: 'Jb', moves: "R U R' F' R U R' U' R' F R2 U' R'", lastTurn: "U'" },
  { name: 'Ra', moves: "R U' R' U' R U R D R' U' R D' R' U2 R'", lastTurn: "U'" },
  { name: 'Rb', moves: "R2 F R U R U' R' F' R U2 R' U2 R", lastTurn: 'U' },
  { name: 'Ga', moves: "R2 U R' U R' U' R U' R2 U' D R' U R D'", lastTurn: "U'" },
  { name: 'Gb', moves: "R' U' R U D' R2 U R' U R U' R U' R2 D", lastTurn: "U'" },
  { name: 'Gc', moves: "R2 U' R U' R U R' U R2 U D' R U' R' D", lastTurn: "U'" },
  { name: 'Gd', moves: "R U R' U' D R2 U' R U' R' U R' U R2 D'", lastTurn: "U'" },
  { name: 'Y', moves: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
  { name: 'V', moves: "R U' R U R' D R D' R U' D R2 U R2 D' R2" },
  { name: 'Na', moves: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'" },
  { name: 'Nb', moves: "R' U R U' R' F' U' F R U R' F R' F' R U' R" },
  { name: 'OLL 1', moves: "R U2 R2 F R F' U2 R' F R F'" },
  { name: 'OLL 2', moves: "F R U R' U' F' f R U R' U' f'" },
  { name: 'OLL 3', moves: "f R U R' U' f' U' F R U R' U' F'" },
  { name: 'OLL 4', moves: "f R U R' U' f' U F R U R' U' F'" },
  { name: 'OLL 17', moves: "R U R' U R' F R F' U2 R' F R F'" },
  { name: 'OLL 18', moves: "r U R' U R U2 r2 U' R U' R' U2 r" },
  { name: 'OLL 19', moves: "r' R U R U R' U' M' R' F R F'" },
  { name: 'OLL 20', moves: "r U R' U' M2 U R U' R' U' M'" },
  { name: 'OLL 21', moves: "R U2 R' U' R U R' U' R U' R'" },
  { name: 'OLL 22', moves: "R U2 R2 U' R2 U' R2 U2 R" },
  { name: 'OLL 23', moves: "R2 D' R U2 R' D R U2 R" },
  { name: 'OLL 24', moves: "r U R' U' r' F R F'" },
  { name: 'OLL 25', moves: "F' r U R' U' r' F R" },
  { name: 'OLL 26', moves: "R U2 R' U' R U' R'" },
  { name: 'OLL 27', moves: "R U R' U R U2 R'" },
  { name: 'OLL 5', moves: "r' U2 R U R' U r" },
  { name: 'OLL 6', moves: "r U2 R' U' R U' r'" },
  { name: 'OLL 7', moves: "r U R' U R U2 r'" },
  { name: 'OLL 8', moves: "r' U' R U' R' U2 r" },
  { name: 'OLL 11', moves: "r U R' U R' F R F' R U2 r'" },
  { name: 'OLL 12', moves: "M' R' U' R U' R' U2 R U' M" },
  { name: 'OLL 39', moves: "L F' L' U' L U F U' L'" },
  { name: 'OLL 40', moves: "R' F R U R' U' F' U R" },
  { name: 'OLL 9', moves: "R U R' U' R' F R2 U R' U' F'" },
  { name: 'OLL 10', moves: "R U R' U R' F R F' R U2 R'" },
  { name: 'OLL 35', moves: "R U2 R2 F R F' R U2 R'" },
  { name: 'OLL 37', moves: "F R' F' R U R U' R'" },
  { name: 'OLL 13', moves: "F U R U' R2 F' R U R U' R'" },
  { name: 'OLL 14', moves: "R' F R U R' F' R F U' F'" },
  { name: 'OLL 15', moves: "r' U' r R' U' R U r' U r" },
  { name: 'OLL 16', moves: "r U r' R U R' U' r U' r'" },
  { name: 'OLL 33', moves: "R U R' U' R' F R F'" },
  { name: 'OLL 45', moves: "F R U R' U' F'" },
  { name: 'OLL 31', moves: "R' U' F U R U' R' F' R" },
  { name: 'OLL 32', moves: "L U F' U' L' U L F L'" },
  { name: 'OLL 43', moves: "R' U' F' U F R" },
  { name: 'OLL 44', moves: "f R U R' U' f'" },
  { name: 'OLL 34', moves: "R U R2 U' R' F R U R U' F'" },
  { name: 'OLL 46', moves: "R' U' R' F R F' U R" },
  { name: 'OLL 36', moves: "L' U' L U' L' U L U L F' L' F" },
  { name: 'OLL 38', moves: "R U R' U R U' R' U' R' F R F'" },
  { name: 'OLL 47', moves: "F' L' U' L U L' U' L U F" },
  { name: 'OLL 48', moves: "F R U R' U' R U R' U' F'" },
  { name: 'OLL 49', moves: "r U' r2 U r2 U r2 U' r" },
  { name: 'OLL 50', moves: "r' U r2 U' r2 U' r2 U r'" },
  { name: 'OLL 53', moves: "r' U' R U' R' U R U' R' U2 r" },
  { name: 'OLL 54', moves: "r U R' U R U' R' U R U2 r'" },
  { name: 'OLL 51', moves: "F U R U' R' U R U' R' F'" },
  { name: 'OLL 52', moves: "R U R' U R U' B U' B' R'" },
  { name: 'OLL 55', moves: "R' F R U R U' R2 F' R2 U' R' U R U R'" },
  { name: 'OLL 56', moves: "r' U' r U' R' U R U' R' U R r' U r" },
  { name: 'OLL 29', moves: "R U R' U' R U' R' F' U' F R U R'" },
  { name: 'OLL 30', moves: "F R' F R2 U' R' U' R U R' F2" },
  { name: 'OLL 41', moves: "R U R' U R U2 R' F R U R' U' F'" },
  { name: 'OLL 42', moves: "R' U' R U' R' U2 R F R U R' U' F'" },
  { name: 'OLL 28', moves: "r U R' U' r' R U R U' R'" },
  { name: 'OLL 57', moves: "R U R' U' M' U R U' r'" },
];

/** The cube as it is held for the last layer. */
const YELLOW_ON_TOP: CubeState = {
  U: 'YYYYYYYYY',
  F: 'GGGGGGGGG',
  R: 'OOOOOOOOO',
  B: 'BBBBBBBBB',
  L: 'RRRRRRRRR',
  D: 'WWWWWWWWW',
};

/** A piece that the moves bring from one place of the top to another, of 0 to 8. */
export interface Arrow {
  from: number;
  to: number;
  /** Two pieces that change places have one arrow with two heads. */
  isSwap: boolean;
}

/** The last layer from above, with green in front. */
export interface LastLayer {
  /** The nine stickers of the top, row by row. */
  top: string;
  /** The stickers beside the top, from left to right and from back to front. */
  back: string;
  front: string;
  left: string;
  right: string;
  /** Where the pieces go; empty while the top is not yellow yet. */
  arrows: Arrow[];
}

const reversed = (stickers: string) => [...stickers].reverse().join('');

/** The case that an algorithm solves. */
export function lastLayerOf({ moves, lastTurn = '' }: Algorithm): LastLayer {
  const all = `${moves} ${lastTurn}`;
  const { U, B, F, L, R } = cubeStateFromMoves(invertMoves(all), YELLOW_ON_TOP);
  return {
    top: U,
    // These two are read from the other side of the cube.
    back: reversed(B.slice(0, 3)),
    right: reversed(R.slice(0, 3)),
    front: F.slice(0, 3),
    left: L.slice(0, 3),
    arrows: U === YELLOW_ON_TOP.U ? arrowsOf(all) : [],
  };
}

function arrowsOf(moves: string): Arrow[] {
  // Every place of the top gets a sticker of its own, to follow it.
  const { U } = cubeStateFromMoves(moves, { ...YELLOW_ON_TOP, U: '012345678' });
  const comesFrom = [...U].map(Number);
  return comesFrom.flatMap((from, to) => {
    const isSwap = comesFrom[from] === to;
    return from === to || (isSwap && from > to) ? [] : [{ from, to, isSwap }];
  });
}
