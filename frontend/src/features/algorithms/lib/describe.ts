import { cubeStateFromMoves, invertMoves, SOLVED_CUBE, splitMoves } from '@/shared/lib/cubeState';
import { numberWord, numberWordCapital } from '@/shared/lib/numberWords';

import type { Algorithm, Way } from './algorithms';
import { allMoves, lastLayerOf } from './lastLayer';

/** Enough for the longest algorithm. */
const LAST_WORD = 21;

/** The moves that turn a layer, and not the whole cube. */
const turnsOf = (moves: string) => splitMoves(moves).filter((move) => !/^[xyz]/.test(move));

/** The name in the browser tab. The other names already say their set. */
export const titleOf = ({ set, name }: Algorithm) => (set === 'PLL' ? `${name} (PLL)` : name);

/** What an algorithm of PLL does with the pieces, or where another case belongs. */
export function summaryOf(algorithm: Algorithm): string {
  const { set, nickname, group } = algorithm;
  if (set !== 'PLL') return nickname ? `Also called ${nickname}` : `Group: ${group}`;

  const { arrows } = lastLayerOf(algorithm);
  // The corners are the even places of the top.
  const [corners, edges] = [0, 1].map((rest) => arrows.filter(({ from }) => from % 2 === rest)) as [
    typeof arrows,
    typeof arrows,
  ];
  const moved = [
    { name: 'corners', arrows: corners },
    { name: 'edges', arrows: edges },
  ].filter((pieces) => pieces.arrows.length > 0);
  if (moved.length === 1 && moved[0]!.arrows.length === 2) {
    return `Two pairs of ${moved[0]!.name} swap`;
  }
  const isSwap = arrows[0]!.isSwap;
  const pieces = moved.map(({ name }) => `${isSwap ? 'two' : 'three'} ${name}`).join(' and ');
  return `${pieces.charAt(0).toUpperCase()}${pieces.slice(1)} ${isSwap ? 'swap' : 'go round'}`;
}

const WHOLE_TURNS = [
  { turn: 'x', like: 'R' },
  { turn: 'y', like: 'U' },
];

/** How to learn the moves: in their parts, and what else is to know about them. */
export function learningTextOf({ moves, parts, lastTurn }: Way): string {
  const count = turnsOf(moves).length;
  return [
    parts.length > 1 && `Learn it in these ${numberWord(parts.length)} groups.`,
    `${numberWordCapital(count, LAST_WORD)} moves in all.`,
    ...WHOLE_TURNS.filter(({ turn }) => moves.includes(turn)).map(
      ({ turn, like }) => `The ${turn} turns the whole cube the way ${like} does.`,
    ),
    lastTurn && `Then ${lastTurn} brings the top into line.`,
  ]
    .filter(Boolean)
    .join(' ');
}

export interface SetUp {
  text: string;
  /** What to do, where it is not the algorithm itself. */
  moves?: string;
}

/** How to get a case on a solved cube. */
export function setUpOf(algorithm: Algorithm): SetUp {
  const { name, moves } = algorithm;
  const undoesItself =
    JSON.stringify(cubeStateFromMoves(`${moves} ${moves}`)) === JSON.stringify(SOLVED_CUBE);
  if (undoesItself) {
    const count = numberWord(turnsOf(moves).length, LAST_WORD);
    return {
      text: `Do the same ${count} moves on a solved cube. ${name} undoes itself, so doing it twice brings you back.`,
    };
  }
  return {
    text: 'Hold a solved cube with yellow on top and do the moves backwards:',
    moves: invertMoves(allMoves(algorithm)),
  };
}

const OTHERS: Record<string, string> = {
  'Edges only': 'edges only',
  'Corners only': 'corners only',
  'Two neighbouring corners, two edges': 'two neighbouring corners',
  'Three corners, three edges': 'three corners and three edges',
  'Two opposite corners, two edges': 'two opposite corners',
};

/** The heading over the other cases of the same group. */
export function othersTitleOf({ set, group }: Algorithm): string {
  if (set === 'F2L') return 'Others in this group';
  return set === 'PLL' ? `Others with ${OTHERS[group]}` : `Others in the group ${group}`;
}
