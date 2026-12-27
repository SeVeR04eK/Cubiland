import type { QueryClient } from '@tanstack/react-query';

import type { Puzzle } from '@/shared/lib/puzzles';

import { forgetSolves } from '../api/queries';
import { createSession, fetchSessions, importSolves, MAX_SOLVES } from '../api/solvingApi';
import type { ImportedSolve } from '../api/types';

/** The web server takes up to a megabyte at once. A character has up to three bytes here. */
const MAX_NOTES = 200_000;

/** Splits the solves into as many as one request can have. */
function partsOf(solves: readonly ImportedSolve[]): ImportedSolve[][] {
  const parts: ImportedSolve[][] = [];
  let left = 0;
  for (const solve of solves) {
    const length = solve.note?.length ?? 0;
    const part = parts.at(-1);
    if (part && part.length < MAX_SOLVES && length <= left) {
      part.push(solve);
      left -= length;
    } else {
      parts.push([solve]);
      left = MAX_NOTES - length;
    }
  }
  return parts;
}

interface SessionToImport {
  name: string;
  puzzle: Puzzle;
  solves: ImportedSolve[];
}

/**
 * Adds the solves of another timer. They go into the user's session with the same
 * name and the same cube, or into a new one. Returns how many of them the user did not have yet.
 *
 * It can be called again after a failure, and with a newer file: nothing is added
 * twice. onProgress gets the number of solves that are done.
 */
export async function importSessions(
  queryClient: QueryClient,
  sessions: SessionToImport[],
  onProgress: (done: number) => void,
): Promise<number> {
  let added = 0;
  let done = 0;
  try {
    // Asked for, because an import that broke off may have created some.
    const existing = await fetchSessions();
    for (const { name, puzzle, solves } of sessions) {
      let session = existing.find((item) => item.name === name && item.puzzle === puzzle);
      if (!session) {
        session = await createSession({ name, puzzle });
        existing.push(session);
      }
      for (const part of partsOf(solves)) {
        added += await importSolves(session.id, part);
        done += part.length;
        onProgress(done);
      }
    }
  } finally {
    // Also after a failure, which can come after a part of the solves.
    forgetSolves(queryClient);
  }
  return added;
}
