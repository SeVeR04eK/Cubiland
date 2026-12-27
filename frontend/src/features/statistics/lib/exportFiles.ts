import { type Solve, type SolveSession, stepTimes } from '@/features/solving';
import { type Puzzle, puzzleName } from '@/shared/lib/puzzles';

/** The solves of a session, oldest first, as programs for spreadsheets and timers list them. */
export interface SessionToExport {
  name: string;
  puzzle: Puzzle;
  solves: Solve[];
}

/** Puts solves, given oldest first, into their sessions, of which the oldest comes first. */
export function bySession(solves: Solve[], sessions: SolveSession[]): SessionToExport[] {
  return sessions
    .toSorted((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map(({ id, name, puzzle }) => ({
      name,
      puzzle,
      solves: solves.filter(({ session_id }) => session_id === id),
    }))
    .filter(({ solves }) => solves.length > 0);
}

const inSeconds = (ms: number) => (ms / 1000).toFixed(3);

/** A spreadsheet would calculate a text that begins like a formula. */
function cell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The form that spreadsheets take for a date, in the time zone of the user. */
const forSpreadsheet = (at: string) => new Date(at).toLocaleString('sv-SE');

const PENALTIES = { NONE: '', PLUS_TWO: '+2', DNF: 'DNF' };

/** One line for each solve. The mark at the beginning tells Excel that it is UTF-8. */
export function toCsv(sessions: SessionToExport[]): string {
  const lines = sessions.flatMap(({ name, puzzle, solves }) =>
    solves.map((solve, index) => {
      const { duration_ms, penalty, scramble, note, reconstruction, solved_at } = solve;
      return [
        cell(name),
        puzzleName(puzzle),
        index + 1,
        inSeconds(duration_ms),
        PENALTIES[penalty],
        penalty === 'DNF' ? '' : inSeconds(duration_ms + (penalty === 'PLUS_TWO' ? 2_000 : 0)),
        stepTimes(solve).map(inSeconds).join(' + '),
        cell(scramble ?? ''),
        forSpreadsheet(solved_at),
        cell(note ?? ''),
        cell(reconstruction ?? ''),
      ].join();
    }),
  );
  const head =
    'Session,Cube,Number,Time (s),Penalty,Result (s),Steps (s),Scramble,Date,Note,Solution';
  return `\uFEFF${[head, ...lines].join('\r\n')}\r\n`;
}

/** Its scrambles for each cube. Without a name it takes those for the 3×3×3. */
const CSTIMER_SCRAMBLES: Record<Puzzle, { scrType?: string }> = {
  CUBE_2: { scrType: '222so' },
  CUBE_3: {},
  CUBE_4: { scrType: '444wca' },
};

const CSTIMER_PENALTIES = { NONE: 0, PLUS_TWO: 2_000, DNF: -1 };

/**
 * The file that csTimer writes itself. Every solve is
 * [[penalty, milliseconds, …], scramble, comment, seconds since 1970]. Behind the
 * time follow the ends of the steps before the last one, the latest first. Other
 * programs know such a file by "session1" at its beginning.
 */
export function toCsTimer(sessions: SessionToExport[]): string {
  const solves = sessions.map(({ solves }, index) => [
    `session${index + 1}`,
    solves.map((solve) => [
      [
        CSTIMER_PENALTIES[solve.penalty],
        solve.duration_ms,
        ...(solve.step_ends_ms ?? []).toReversed(),
      ],
      solve.scramble ?? '',
      // It has only one text for each solve.
      [solve.note, solve.reconstruction].filter(Boolean).join('\n\n'),
      Math.floor(Date.parse(solve.solved_at) / 1000),
    ]),
  ]);
  const names = sessions.map(({ name, puzzle }, index) => [
    index + 1,
    { name, opt: CSTIMER_SCRAMBLES[puzzle], rank: index + 1 },
  ]);
  return JSON.stringify({
    ...Object.fromEntries(solves),
    properties: {
      session: 1,
      sessionN: sessions.length,
      // A text inside the text, as csTimer keeps it.
      sessionData: JSON.stringify(Object.fromEntries(names)),
    },
  });
}
