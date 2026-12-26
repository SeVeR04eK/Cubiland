import { type Algorithm, ALGORITHMS } from './algorithms';

/** Lower-case words: "Anti-Sune" is the same as "anti sune". */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
    .trim();
const withoutSpaces = (text: string) => text.replaceAll(' ', '');

/** What a case can be found by. "OLL 27" also stands for "27", and "PLL T" for "T". */
function namesOf({ set, name, nickname, group }: Algorithm): string[] {
  if (set === 'PLL') return [plain(`PLL ${name}`)];
  if (set === 'F2L') return [plain(name)];
  // The shapes of OLL are names that cubers use; the groups of the others are only headings.
  return [name, nickname ?? '', group].map(plain);
}

const isWhole = (name: string, query: string) =>
  withoutSpaces(name) === withoutSpaces(query) || name.split(' ').includes(query);

const isBeginning = (name: string, query: string) =>
  name.startsWith(query) || name.split(' ').some((word) => word.startsWith(query));

/** What was typed as moves with a space between them, or nothing if it is something else. */
function movesIn(query: string): string | undefined {
  // Phones write a curly apostrophe, and "Rw" is another way to write "r".
  const typed = query
    .replace(/[’‘`´]/g, "'")
    .replace(/[\s()]+/g, '')
    .replace(/([RLUDFB])w/g, (_, face: string) => face.toLowerCase());
  const moves = typed.match(/[RLUDFBMESxyz](?:2'?|')?/gi) ?? [];
  if (moves.length === 0 || moves.join('') !== typed) return undefined;
  return moves.map((move) => move.replace("2'", '2')).join(' ');
}

/** Whether these moves stand in a row. The last one can still be half typed. */
const hasMoves = (moves: string, part: string) => ` ${moves}`.includes(` ${part}`);

/**
 * The cases that are called what was typed, or that have these moves. The best
 * kind of match decides: "T" is the case T, and not every name with a T in it.
 * Moves are looked for in all algorithms of a case.
 */
export function findAlgorithms(typed: string): readonly Algorithm[] {
  const query = plain(typed);
  if (!query) return ALGORITHMS;

  // Only cases of PLL are called "perm", for permutation.
  const name = query.replace(/ ?perm$/, '');
  const isPerm = name !== query;
  const all = isPerm ? ALGORITHMS.filter(({ set }) => set === 'PLL') : ALGORITHMS;
  if (!name) return all;

  const moves = movesIn(typed);
  const kinds: ((algorithm: Algorithm) => boolean)[] = [
    (algorithm) => namesOf(algorithm).some((each) => isWhole(each, name)),
    // "F2" is a move, although the names of F2L begin with it.
    (algorithm) => name !== 'f2' && namesOf(algorithm).some((each) => isBeginning(each, name)),
    ({ ways }) => moves !== undefined && ways.some((way) => hasMoves(way.moves, moves)),
    // "r" is another move than "R", but not everyone types it so.
    ({ ways }) =>
      moves !== undefined &&
      ways.some((way) => hasMoves(way.moves.toLowerCase(), moves.toLowerCase())),
  ];
  for (const matches of kinds) {
    const found = all.filter(matches);
    if (found.length > 0) return found;
  }
  return [];
}
