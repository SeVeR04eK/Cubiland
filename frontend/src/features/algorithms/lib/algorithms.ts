import { OTHER_WAYS } from './otherWays';

export type AlgorithmSet = 'PLL' | 'OLL' | 'F2L';
/** The sets whose cases show on the top of the cube. */
export type LastLayerSet = Exclude<AlgorithmSet, 'F2L'>;

/** An algorithm that solves a case. */
export interface Way {
  moves: string;
  /** The same moves in the few parts that are easy to remember. */
  parts: string[];
  /** The turn of the whole top layer that is left after the moves. */
  lastTurn?: string;
}

/** A case with the moves that solve it. */
export interface Algorithm extends Way {
  /** Its part of an address, such as "pll-t", "oll-27" or "f2l-4". */
  id: string;
  set: AlgorithmSet;
  /** What cubers call the case: "T", "OLL 27" or "F2L 4". */
  name: string;
  /** Another name that many cubers use, such as "Sune". */
  nickname?: string;
  /** The cases that look alike. */
  group: string;
  /** All algorithms for the case, beginning with the usual one. */
  ways: readonly Way[];
}

/** Here a line between two moves begins a new part. */
type Case = Pick<Algorithm, 'name' | 'nickname' | 'moves' | 'lastTurn'>;

const PART_END = ' | ';

/** The name where the set is known: "T", or only the number of "OLL 27". */
export const shortNameOf = ({ name }: Pick<Algorithm, 'name'>) => name.replace(/^(OLL|F2L) /, '');

/** The cases that put the pieces of the last layer in place, by what they move. */
const PLL: Record<string, Case[]> = {
  'Edges only': [
    { name: 'Ua', moves: "M2 U | M U2 M' | U M2" },
    { name: 'Ub', moves: "M2 U' | M U2 M' | U' M2" },
    { name: 'H', moves: 'M2 U M2 U2 | M2 U M2' },
    { name: 'Z', moves: "M' U M2 U | M2 U M' | U2 M2", lastTurn: "U'" },
  ],
  'Corners only': [
    { name: 'Aa', moves: "x R' U R' D2 | R U' R' D2 | R2 x'" },
    { name: 'Ab', moves: "x R2 D2 | R U R' D2 | R U' R x'" },
    { name: 'E', moves: "x' R U' R' D | R U R' D' | R U R' D | R U' R' D' x" },
  ],
  'Two neighbouring corners, two edges': [
    { name: 'T', moves: "R U R' U' | R' F R2 | U' R' U' | R U R' F'" },
    { name: 'F', moves: "R' U' F' | R U R' U' | R' F R2 | U' R' U' | R U R' U R" },
    { name: 'Ja', moves: "x R2 F R F' | R U2 | r' U r | U2 x'" },
    { name: 'Jb', moves: "R U R' F' | R U R' U' | R' F R2 | U' R'", lastTurn: "U'" },
    { name: 'Ra', moves: "R U' R' U' | R U R D | R' U' R D' | R' U2 R'", lastTurn: "U'" },
    { name: 'Rb', moves: "R2 F | R U R U' | R' F' | R U2 R' U2 R", lastTurn: 'U' },
  ],
  'Three corners, three edges': [
    { name: 'Ga', moves: "R2 U R' U | R' U' R U' | R2 U' D | R' U R D'", lastTurn: "U'" },
    { name: 'Gb', moves: "R' U' R | U D' R2 | U R' U R | U' R U' R2 D", lastTurn: "U'" },
    { name: 'Gc', moves: "R2 U' R U' | R U R' U | R2 U D' | R U' R' D", lastTurn: "U'" },
    { name: 'Gd', moves: "R U R' | U' D R2 | U' R U' R' | U R' U R2 D'", lastTurn: "U'" },
  ],
  'Two opposite corners, two edges': [
    { name: 'Y', moves: "F R U' R' U' | R U R' F' | R U R' U' | R' F R F'" },
    { name: 'V', moves: "R U' R U | R' D R D' | R U' D | R2 U R2 D' R2" },
    { name: 'Na', moves: "R U R' U | R U R' F' | R U R' U' | R' F R2 U' R' | U2 R U' R'" },
    { name: 'Nb', moves: "R' U R U' | R' F' U' F | R U R' | F R' F' | R U' R" },
  ],
};

/** The cases that turn the top yellow, by the shape that is already there. */
const OLL: Record<string, Case[]> = {
  Dot: [
    { name: 'OLL 1', moves: "R U2 R2 | F R F' U2 | R' F R F'" },
    { name: 'OLL 2', moves: "F R U R' U' F' | f R U R' U' f'" },
    { name: 'OLL 3', moves: "f R U R' U' f' U' | F R U R' U' F'" },
    { name: 'OLL 4', moves: "f R U R' U' f' U | F R U R' U' F'" },
    { name: 'OLL 17', moves: "R U R' U | R' F R F' U2 | R' F R F'" },
    { name: 'OLL 18', moves: "r U R' U | R U2 r2 | U' R U' R' | U2 r" },
    { name: 'OLL 19', moves: "r' R U | R U R' U' M' | R' F R F'" },
    { name: 'OLL 20', moves: "r U R' U' | M2 U | R U' R' U' M'" },
  ],
  Cross: [
    { name: 'OLL 21', nickname: 'H', moves: "R U2 R' U' | R U R' U' | R U' R'" },
    { name: 'OLL 22', nickname: 'Pi', moves: "R U2 | R2 U' R2 U' | R2 U2 R" },
    { name: 'OLL 23', nickname: 'Headlights', moves: "R2 D' | R U2 R' | D R U2 R" },
    { name: 'OLL 24', nickname: 'Chameleon', moves: "r U R' U' | r' F R F'" },
    { name: 'OLL 25', nickname: 'Bowtie', moves: "F' r U R' U' | r' F R" },
    { name: 'OLL 26', nickname: 'Anti-Sune', moves: "R U2 R' | U' R U' R'" },
    { name: 'OLL 27', nickname: 'Sune', moves: "R U R' U | R U2 R'" },
  ],
  'Small lightning': [
    { name: 'OLL 7', moves: "r U R' U | R U2 r'" },
    { name: 'OLL 8', moves: "r' U' R U' | R' U2 r" },
    { name: 'OLL 11', moves: "r U R' U | R' F R F' | R U2 r'" },
    { name: 'OLL 12', moves: "M' R' U' R U' | R' U2 R | U' M" },
  ],
  Fish: [
    { name: 'OLL 9', moves: "R U R' U' | R' F R2 | U R' U' F'" },
    { name: 'OLL 10', moves: "R U R' U | R' F R F' | R U2 R'" },
    { name: 'OLL 35', moves: "R U2 | R2 F R F' | R U2 R'" },
    { name: 'OLL 37', moves: "F R' F' R | U R U' R'" },
  ],
  Knight: [
    { name: 'OLL 13', moves: "F U R U' | R2 F' R | U R U' R'" },
    { name: 'OLL 14', moves: "R' F R U | R' F' R | F U' F'" },
    { name: 'OLL 15', moves: "r' U' r | R' U' R U | r' U r" },
    { name: 'OLL 16', moves: "r U r' | R U R' U' | r U' r'" },
  ],
  P: [
    { name: 'OLL 31', moves: "R' U' F | U R U' | R' F' R" },
    { name: 'OLL 32', moves: "L U F' | U' L' U | L F L'" },
    { name: 'OLL 43', moves: "R' U' F' | U F R" },
    { name: 'OLL 44', moves: "f | R U R' U' | f'" },
  ],
  Line: [
    { name: 'OLL 51', moves: "F | U R U' R' | U R U' R' | F'" },
    { name: 'OLL 52', moves: "R U R' U | R U' | B U' B' R'" },
    { name: 'OLL 55', moves: "R' F R U | R U' R2 F' | R2 U' R' U | R U R'" },
    { name: 'OLL 56', moves: "r' U' r | U' R' U R | U' R' U R | r' U r" },
  ],
  Awkward: [
    { name: 'OLL 29', moves: "R U R' U' | R U' R' | F' U' F | R U R'" },
    { name: 'OLL 30', moves: "F R' F | R2 U' R' | U' R U R' F2" },
    { name: 'OLL 41', moves: "R U R' U | R U2 R' | F R U R' U' F'" },
    { name: 'OLL 42', moves: "R' U' R U' | R' U2 R | F R U R' U' F'" },
  ],
  L: [
    { name: 'OLL 47', moves: "F' | L' U' L U | L' U' L U | F" },
    { name: 'OLL 48', moves: "F | R U R' U' | R U R' U' | F'" },
    { name: 'OLL 49', moves: "r U' r2 | U r2 U | r2 U' r" },
    { name: 'OLL 50', moves: "r' U r2 | U' r2 U' | r2 U r'" },
    { name: 'OLL 53', moves: "r' U' R U' | R' U R U' | R' U2 r" },
    { name: 'OLL 54', moves: "r U R' U | R U' R' U | R U2 r'" },
  ],
  T: [
    { name: 'OLL 33', moves: "R U R' U' | R' F R F'" },
    { name: 'OLL 45', moves: "F | R U R' U' | F'" },
  ],
  C: [
    { name: 'OLL 34', moves: "R U R2 | U' R' F | R U R U' F'" },
    { name: 'OLL 46', moves: "R' U' | R' F R F' | U R" },
  ],
  Square: [
    { name: 'OLL 5', moves: "r' U2 R | U R' U r" },
    { name: 'OLL 6', moves: "r U2 R' | U' R U' r'" },
  ],
  'Big lightning': [
    { name: 'OLL 39', moves: "L F' L' | U' L U | F U' L'" },
    { name: 'OLL 40', moves: "R' F R | U R' U' | F' U R" },
  ],
  W: [
    { name: 'OLL 36', moves: "L' U' L U' | L' U L U | L F' L' F" },
    { name: 'OLL 38', moves: "R U R' U | R U' R' U' | R' F R F'" },
  ],
  'Corners solved': [
    { name: 'OLL 28', moves: "r U R' U' | r' R | U R U' R'" },
    { name: 'OLL 57', moves: "R U R' U' | M' | U R U' r'" },
  ],
};

/**
 * The cases of the first two layers, by where the corner and its edge are. Every
 * one has its slot at the front right and, if the corner is on top, the corner above it.
 */
const F2L: Record<string, Case[]> = {
  'Ready to go in': [
    { name: 'F2L 1', moves: "U R U' R'" },
    { name: 'F2L 2', moves: "F R' F' R" },
    { name: 'F2L 3', moves: "F' U' F" },
    { name: 'F2L 4', moves: "R U R'" },
  ],
  'Both on top, white to the side': [
    { name: 'F2L 5', moves: "U' R U R' | U2 R U' R'" },
    { name: 'F2L 6', moves: "U F' U' F | U2 F' U F" },
    { name: 'F2L 7', moves: "U' R U2 R' | U2 R U' R'" },
    { name: 'F2L 8', moves: "U F' U2 F | U2 F' U F" },
    { name: 'F2L 9', moves: "U' R U' R' | U F' U' F" },
    { name: 'F2L 10', moves: "U' R U R' | U R U R'" },
    { name: 'F2L 11', moves: "U' R U2 R' | U F' U' F" },
    { name: 'F2L 12', moves: "R U' R' U | R U' R' | U2 R U' R'" },
    { name: 'F2L 13', moves: "U F' U F | U' F' U' F" },
    { name: 'F2L 14', moves: "U' R U' R' | U R U R'" },
    { name: 'F2L 15', moves: "F' U F | U2 R U R'" },
    { name: 'F2L 16', moves: "R U' R' | U2 F' U' F" },
  ],
  'Both on top, white up': [
    { name: 'F2L 17', moves: "R U2 R' | U' R U R'" },
    { name: 'F2L 18', moves: "F' U2 F | U F' U' F" },
    { name: 'F2L 19', moves: "U R U2 R' | U R U' R'" },
    { name: 'F2L 20', moves: "U' F' U2 F | U' F' U F" },
    { name: 'F2L 21', moves: "R U' R' | U2 R U R'" },
    { name: 'F2L 22', moves: "F' U F | U2 F' U' F" },
    { name: 'F2L 23', moves: "U R U' R' | U' R U' R' | U R U' R'" },
    { name: 'F2L 24', moves: "U' F' U F | U F' U F | U' F' U F" },
  ],
  'Corner in its slot': [
    { name: 'F2L 25', moves: "U' F' U F | U R U' R'" },
    { name: 'F2L 26', moves: "U R U' R' | U' F' U F" },
    { name: 'F2L 27', moves: "R U' R' | U R U' R'" },
    { name: 'F2L 28', moves: "F' U F | U' F' U F" },
    { name: 'F2L 29', moves: "F' U' F | U F' U' F" },
    { name: 'F2L 30', moves: "R U R' | U' R U R'" },
  ],
  'Edge in its slot': [
    { name: 'F2L 31', moves: "U' R' F R F' | R U' R'" },
    { name: 'F2L 32', moves: "U R U' R' | U R U' R' | U R U' R'" },
    { name: 'F2L 33', moves: "U' R U' R' | U2 R U' R'" },
    { name: 'F2L 34', moves: "U R U R' | U2 R U R'" },
    { name: 'F2L 35', moves: "U' R U R' | U F' U' F" },
    { name: 'F2L 36', moves: "U F' U' F | U' R U R'" },
  ],
  'Both in the slot': [
    { name: 'F2L 37', moves: "R2 U2 | F R2 F' | U2 R' U R'" },
    { name: 'F2L 38', moves: "R U' R' | U' R U R' | U2 R U' R'" },
    { name: 'F2L 39', moves: "R U' R' | U R U2 R' | U R U' R'" },
    { name: 'F2L 40', moves: "r U' r' | U2 r U r' | R U R'" },
    { name: 'F2L 41', moves: "R U' R' | r U' r' | U2 r U r'" },
  ],
};

function algorithmsOf(set: AlgorithmSet, groups: Record<string, Case[]>): Algorithm[] {
  return Object.entries(groups).flatMap(([group, cases]) =>
    cases.map(({ name, nickname, moves, lastTurn }) => {
      const ways = [[moves, lastTurn] as const, ...(OTHER_WAYS[name] ?? [])].map(wayOf);
      return {
        id: `${set}-${shortNameOf({ name })}`.toLowerCase(),
        set,
        name,
        nickname,
        group,
        ways,
        ...ways[0]!,
      };
    }),
  );
}

function wayOf([moves, lastTurn]: readonly [string, string?]): Way {
  return { moves: moves.replaceAll(PART_END, ' '), parts: moves.split(PART_END), lastTurn };
}

/** The case with other moves of its own list, or as it is when it does not have them. */
export function withMoves(algorithm: Algorithm, moves: string | undefined): Algorithm {
  const way = algorithm.ways.find((each) => each.moves === moves);
  return way && way.moves !== algorithm.moves ? { ...algorithm, ...way } : algorithm;
}

/**
 * The cases of the last layer, in the order in which the app shows them. Their
 * pictures are worked out from the moves, so the two always belong together.
 */
export const LAST_LAYER: readonly Algorithm[] = [
  ...algorithmsOf('PLL', PLL),
  ...algorithmsOf('OLL', OLL),
];

/** All cases, beginning with those of the last layer. */
export const ALGORITHMS: readonly Algorithm[] = [...LAST_LAYER, ...algorithmsOf('F2L', F2L)];

/** The case with this id, if there is one. */
export function algorithmWithId(id: string | undefined): Algorithm | undefined {
  return ALGORITHMS.find((algorithm) => algorithm.id === id);
}

export interface AlgorithmGroup {
  name: string;
  algorithms: Algorithm[];
}

/** The groups that these cases belong to, in the same order. */
export function groupsOf(algorithms: readonly Algorithm[]): AlgorithmGroup[] {
  const groups = new Map<string, Algorithm[]>();
  for (const algorithm of algorithms) {
    groups.set(algorithm.group, [...(groups.get(algorithm.group) ?? []), algorithm]);
  }
  return [...groups].map(([name, cases]) => ({ name, algorithms: cases }));
}
