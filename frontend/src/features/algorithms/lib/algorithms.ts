export type AlgorithmSet = 'PLL' | 'OLL';

export interface Algorithm {
  /** Its part of an address, such as "pll-t" or "oll-27". */
  id: string;
  set: AlgorithmSet;
  /** What cubers call the case: "T", or "OLL 27". */
  name: string;
  /** Another name that many cubers use, such as "Sune". */
  nickname?: string;
  /** The cases that look alike. */
  group: string;
  moves: string;
  /** The same moves in the few parts that are easy to remember. */
  parts: string[];
  /** The turn of the whole top layer that is left after the moves. */
  lastTurn?: string;
}

/** Here a line between two moves begins a new part. */
type Case = Pick<Algorithm, 'name' | 'nickname' | 'moves' | 'lastTurn'>;

const PART_END = ' | ';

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

function algorithmsOf(set: AlgorithmSet, groups: Record<string, Case[]>): Algorithm[] {
  return Object.entries(groups).flatMap(([group, cases]) =>
    cases.map((each) => ({
      ...each,
      id: `${set}-${each.name.replace('OLL ', '')}`.toLowerCase(),
      set,
      group,
      moves: each.moves.replaceAll(PART_END, ' '),
      parts: each.moves.split(PART_END),
    })),
  );
}

/**
 * The cases of the last layer, in the order in which the app shows them. Their
 * pictures are worked out from the moves, so the two always belong together.
 */
export const ALGORITHMS: readonly Algorithm[] = [
  ...algorithmsOf('PLL', PLL),
  ...algorithmsOf('OLL', OLL),
];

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
