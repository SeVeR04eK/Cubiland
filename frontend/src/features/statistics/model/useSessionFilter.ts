import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';

import { puzzlesOf, sessionsQuery, type SolveSource, sourceSearch } from '@/features/solving';
import { puzzleInAddress, PUZZLES, USUAL_PUZZLE } from '@/shared/lib/puzzles';

/**
 * What the statistics are about, from the address: one session with ?session=<id>,
 * or all sessions with a cube, such as ?cube=4x4x4. Without either it is the 3×3×3.
 */
export function useSessionFilter() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sessions = useQuery(sessionsQuery());
  // An address can name a session that is deleted by now, or a cube without one.
  const wanted = searchParams.get('session');
  const session = sessions.data?.find(({ id }) => id === wanted);
  const cube = PUZZLES.find((puzzle) => puzzleInAddress(puzzle) === searchParams.get('cube'));
  const puzzles = sessions.data ? puzzlesOf(sessions.data) : [cube ?? USUAL_PUZZLE];
  const puzzle =
    session?.puzzle ??
    [cube, USUAL_PUZZLE].find((item) => item && puzzles.includes(item)) ??
    puzzles[0] ??
    USUAL_PUZZLE;
  const source: SolveSource = session || !sessions.data ? (wanted ?? puzzle) : puzzle;

  return {
    sessions: sessions.data,
    isPending: sessions.isPending,
    session,
    /** The cubes that the user has sessions for. */
    puzzles,
    /** The cube of the source, which for a session is known once they are loaded. */
    puzzle,
    source,
    search: sourceSearch(source),
    select: (next: SolveSource) =>
      setSearchParams(sourceSearch(next), { replace: true, preventScrollReset: true }),
  };
}
