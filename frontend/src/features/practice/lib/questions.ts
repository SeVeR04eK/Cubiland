import { type Algorithm, ALGORITHMS, cubeOf, groupsOf } from '@/features/algorithms';
import { type CubeState, cubeStateFromMoves } from '@/shared/lib/cubeState';

/** How many questions a drill has (BR-PRC-002). */
export const QUESTION_COUNT = 10;
const ANSWER_COUNT = 4;

/** The cases to tell apart: the pieces of the last layer that are not in place yet. */
export const CASES = ALGORITHMS.filter(({ set }) => set === 'PLL');
/** With the corners in their names only, as the edges tell no two groups apart. */
export const CASE_GROUPS = groupsOf(CASES).map(({ name }) => ({
  name,
  label: name.split(',')[0]!,
}));

export const caseOf = (id: string) => CASES.find((item) => item.id === id);

export interface Question {
  right: Algorithm;
  /** The case on a cube, turned and in colours that differ from question to question. */
  cube: CubeState;
  /** The names to choose from, with the right one among them. */
  answers: Algorithm[];
}

/** From 0 up to 1, as Math.random gives it. */
type Random = () => number;

function shuffled<Item>(items: readonly Item[], random: Random): Item[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [result[last], result[other]] = [result[other]!, result[last]!];
  }
  return result;
}

/**
 * Every case comes once before one comes again, and none twice in a row. Two cases
 * may do so: if they always took turns, one would know the next answer.
 */
function drawCases(cases: readonly Algorithm[], count: number, random: Random): Algorithm[] {
  const drawn: Algorithm[] = [];
  while (drawn.length < count) {
    const round = shuffled(cases, random);
    if (round.length > 2 && round[0] === drawn.at(-1)) round.push(round.shift()!);
    drawn.push(...round);
  }
  return drawn.slice(0, count);
}

/**
 * Two cases that look alike, because the difference is what there is to learn,
 * and one from elsewhere, from those that are practised if possible.
 */
function answersFor(right: Algorithm, cases: readonly Algorithm[], random: Random): Algorithm[] {
  const others = shuffled(CASES, random).filter((item) => item !== right);
  const alike = others.filter(({ group }) => group === right.group);
  const elsewhere = others.filter((item) => !alike.includes(item));
  const wrong = [
    ...alike.slice(0, 2),
    ...elsewhere.filter((item) => cases.includes(item)),
    ...elsewhere,
  ];
  return shuffled([right, ...wrong.slice(0, ANSWER_COUNT - 1)], random);
}

const TURNS = ['', 'U', 'U2', "U'"];
/** The colours of the sides in the order in which they stand around the cube. */
const AROUND = 'GOBR';

/** The case with its top turned, on a cube that is held with another side in front. */
export function caseOnCube(algorithm: Algorithm, turn: number, front: number): CubeState {
  const cube = cubeStateFromMoves(TURNS[turn]!, cubeOf(algorithm));
  const recoloured = Object.entries(cube).map(([face, stickers]: [string, string]) => [
    face,
    stickers.replace(/[GOBR]/g, (color) => AROUND[(AROUND.indexOf(color) + front) % 4]!),
  ]);
  return Object.fromEntries(recoloured) as CubeState;
}

/** The questions of one drill about these cases. */
export function createQuestions(
  cases: readonly Algorithm[],
  random: Random = Math.random,
): Question[] {
  const quarter = () => Math.floor(random() * 4);
  return drawCases(cases, QUESTION_COUNT, random).map((right) => ({
    right,
    cube: caseOnCube(right, quarter(), quarter()),
    answers: answersFor(right, cases, random),
  }));
}
