import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { USUAL_PUZZLE } from '@/shared/lib/puzzles';

import { recentSolvesQuery } from '../api/queries';
import { byNewest } from '../lib/averages';
import { useUnsavedSolves } from './unsavedSolves';
import { useCurrentSession } from './useCurrentSession';
import { useSessionStatistics } from './useSessionStatistics';

/** The current session of a signed-in user, with the solves that are not saved yet. */
export function useMemberSolves(userId: string) {
  const { sessions, session, sessionId, puzzle } = useCurrentSession(userId);
  const recent = useQuery({ ...recentSolvesQuery(sessionId ?? ''), enabled: sessionId !== null });

  const waiting = useUnsavedSolves((state) => state.solves);
  const failed = useUnsavedSolves((state) => state.failed);
  const unsaved = useMemo(
    () => waiting.filter((solve) => solve.user_id === userId),
    [waiting, userId],
  );
  // Personal bests are those of one cube.
  const unsavedWithCube = useMemo(
    () => unsaved.filter((solve) => (solve.puzzle ?? USUAL_PUZZLE) === puzzle),
    [unsaved, puzzle],
  );
  // Without a session it ended before they were loaded, and goes into this one.
  const unsavedHere = useMemo(
    () => unsavedWithCube.filter((solve) => (solve.session_id ?? sessionId) === sessionId),
    [unsavedWithCube, sessionId],
  );
  // A solve whose save went through without an answer is in both lists.
  const saved = (recent.data?.items ?? []).filter(
    (solve) => !unsavedHere.some(({ id }) => id === solve.id),
  );
  const { statistics, personalBest, hasFailed, retry } = useSessionStatistics({
    sessionId,
    recent: recent.data,
    unsavedHere,
    unsavedWithCube,
    puzzle,
  });

  return {
    sessions,
    session,
    sessionId,
    puzzle,
    /** Newest first; of a long session only the last ones. */
    solves: [...unsavedHere, ...saved].sort(byNewest),
    /** Those that are not saved yet, in any session. */
    unsaved,
    /** Unknown while they load. */
    total:
      recent.data &&
      recent.data.pagination.total - recent.data.items.length + saved.length + unsavedHere.length,
    metrics: statistics,
    personalBest,
    /** Those that could not be saved so far, in any session. */
    failed: unsaved.filter(({ id }) => failed.includes(id)),
    hasFailedToLoad: sessions.isError || recent.isError,
    reload: () => void (sessions.isError ? sessions.refetch() : recent.refetch()),
    /** Some averages of a long session come from the API. */
    lacksAverages: hasFailed,
    reloadAverages: retry,
  };
}
