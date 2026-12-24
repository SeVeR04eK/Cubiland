import { type CubeState, cubeStateFromMoves } from './cubeState';

const FACE_PAIRS = ['UD', 'LR', 'FB'];
const SUFFIXES = ['', "'", '2'];
const LENGTH = 21;

/** Random numbers from 0 to 1 that are the same for the same text (FNV-1a, then mulberry32). */
function randomFrom(text: string): () => number {
  let seed = 0x811c9dc5;
  for (const character of text) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 0x01000193);
  }
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32;
  };
}

/**
 * The scramble of a day, the same one for everybody. It is worked out from the
 * date, because it is shown to visitors before anything is loaded.
 */
export function dailyScramble(day = new Date()): { moves: string; state: CubeState } {
  const random = randomFrom([day.getFullYear(), day.getMonth() + 1, day.getDate()].join('-'));
  const moves = randomMoves(LENGTH, random);
  return { moves, state: cubeStateFromMoves(moves) };
}

/** Face turns, none of which adds to or takes back one before it. */
export function randomMoves(length: number, random = Math.random): string {
  const pick = <T>(items: ArrayLike<T>) => items[Math.floor(random() * items.length)] as T;

  const faces: string[] = [];
  while (faces.length < length) {
    const pair = pick(FACE_PAIRS);
    const face = pick(pair);
    // Turns of the same face, also with only its opposite between them, add up to one.
    const earlier = faces.at(-1) !== undefined && pair.includes(faces.at(-1) as string);
    if (earlier && (faces.at(-1) === face || pair.includes(faces.at(-2) ?? '-'))) continue;
    faces.push(face);
  }
  return faces.map((face) => face + pick(SUFFIXES)).join(' ');
}
