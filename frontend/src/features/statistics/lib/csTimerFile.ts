import type { ImportedSolve } from '@/features/solving';
import { type Puzzle, PUZZLES, USUAL_PUZZLE } from '@/shared/lib/puzzles';

/** A session as csTimer has written it. */
export interface FileSession {
  /** Its number in the file. */
  id: number;
  name: string;
  /** Missing for what Cubiland does not know: other puzzles, and parts of a solve. */
  puzzle: Puzzle | undefined;
  /** Oldest first. */
  solves: ImportedSolve[];
}

export interface CsTimerFile {
  sessions: FileSession[];
  /** How many solves have no date in the file, as in those of old versions. */
  undated: number;
}

const MAX_NAME = 50;
const MAX_SCRAMBLE = 500;
const MAX_NOTE = 1_000;
const MAX_STEPS = 10;
const MAX_DURATION_MS = 86_400_000;
const PLUS_TWO_MS = 2_000;
/** csTimer began to keep dates later than this. */
const BEFORE_DATES = Date.UTC(2017, 0, 1) / 1000;
const DAY = 86_400;
/** csTimer's names of the scrambles for whole solves, also one-handed, blindfolded and by feet. */
const WHOLE_SOLVES: Record<Puzzle, string[]> = {
  CUBE_2: ['222so', '222o', '2223', '222nb', '222easy'],
  CUBE_3: ['333', '333o', '333noob', '333oh', '333ni', '333ft'],
  CUBE_4: ['444wca', '444', '444m', '444yj', '444bld'],
};

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Some versions write parts of the file as a text inside the text. */
function unpacked(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** Reads the file that csTimer exports; null for any other. */
export function readCsTimerFile(text: string): CsTimerFile | null {
  const file = unpacked(text.replace(/^\uFEFF/, ''));
  if (!isObject(file)) return null;
  const numbers = Object.keys(file)
    .map((key) => /^session(\d+)$/.exec(key)?.[1])
    .filter((number) => number !== undefined);
  if (numbers.length === 0) return null;

  const properties = unpacked(file.properties);
  const about = isObject(properties) ? unpacked(properties.sessionData) : undefined;
  let undated = 0;
  const sessions = numbers.map((number) => {
    const records = unpacked(file[`session${number}`]);
    const { solves, withoutDate } = readSolves(
      Array.isArray(records) ? records : [],
      // A day for each session, so that solves of two never have the same time.
      BEFORE_DATES - Number(number) * DAY,
    );
    undated += withoutDate;
    const data = isObject(about) && isObject(about[number]) ? about[number] : {};
    return {
      id: Number(number),
      name: nameOf(data.name, number),
      puzzle: puzzleOf(data),
      rank: typeof data.rank === 'number' ? data.rank : Number(number),
      solves,
    };
  });
  return {
    sessions: sessions
      .filter(({ solves }) => solves.length > 0)
      .toSorted((a, b) => a.rank - b.rank)
      .map(({ id, name, puzzle, solves }) => ({ id, name, puzzle, solves })),
    undated,
  };
}

/** A session that nobody has named has only its number, which says nothing here. */
function nameOf(name: unknown, number: string): string {
  const text = String(name ?? '').trim();
  return text === '' || text === number ? `csTimer ${number}` : cut(text, MAX_NAME);
}

/** Never through the middle of an emoji, which would leave a broken character. */
function cut(text: string, length: number): string {
  return text
    .slice(0, length)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim();
}

/** The kind of scramble decides it. Without one, csTimer uses those for the 3×3×3. */
function puzzleOf({ opt, scr }: Json): Puzzle | undefined {
  const kind = (isObject(opt) ? opt.scrType : undefined) ?? scr;
  if (kind === undefined) return USUAL_PUZZLE;
  return PUZZLES.find((puzzle) => WHOLE_SOLVES[puzzle].includes(String(kind)));
}

/**
 * When the steps before the last one ended. The file has the latest first, behind
 * the time of the solve.
 */
function readSteps(ends: unknown[], duration: number): number[] | null {
  const steps = ends.map((end) => (typeof end === 'number' ? Math.round(end) : NaN)).toReversed();
  const isInOrder = [...steps, duration].every((end, index) => end >= (steps[index - 1] ?? 0));
  return steps.length > 0 && steps.length < MAX_STEPS && isInOrder ? steps : null;
}

/**
 * Each is [[penalty, milliseconds, …], scramble, comment, seconds since 1970].
 * Those without a date come after `start`, also in seconds.
 */
function readSolves(
  records: unknown[],
  start: number,
): { solves: ImportedSolve[]; withoutDate: number } {
  const solves: ImportedSolve[] = [];
  let withoutDate = 0;
  let last = start;
  for (const record of records) {
    if (!Array.isArray(record) || !Array.isArray(record[0])) continue;
    const [penalty, measured, ...ends] = record[0] as unknown[];
    if (typeof penalty !== 'number' || typeof measured !== 'number') continue;
    // A greater penalty than two seconds becomes a part of the time.
    const duration = Math.round(measured + Math.max(0, penalty - PLUS_TWO_MS));
    if (!(duration >= 0 && duration <= MAX_DURATION_MS)) continue;

    const seconds = Number(record[3]);
    if (seconds > 0 && seconds < 1e11) {
      last = Math.floor(seconds);
    } else {
      // Behind the one before it, so that the solves stay in their order.
      last += 1;
      withoutDate += 1;
    }
    const [scramble, comment] = [record[1], record[2]].map((text) =>
      typeof text === 'string' ? text.replaceAll('\0', '').trim() : '',
    );
    solves.push({
      duration_ms: duration,
      step_ends_ms: readSteps(ends, duration),
      penalty: penalty < 0 ? 'DNF' : penalty > 0 ? 'PLUS_TWO' : 'NONE',
      scramble: scramble && scramble.length <= MAX_SCRAMBLE ? scramble : null,
      note: comment ? cut(comment, MAX_NOTE) : null,
      solved_at: new Date(last * 1000).toISOString(),
    });
  }
  return { solves, withoutDate };
}
