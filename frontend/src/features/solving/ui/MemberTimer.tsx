import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { Button, Spinner, StatusMessage, toast } from '@/shared/ui';

import { RECENT_SOLVES, recentSolvesQuery, sessionsQuery, showSavedSolve } from '../api/queries';
import { updatePenalty } from '../api/solvingApi';
import type { Penalty, TimedSolve } from '../api/types';
import { formatMeasured } from '../lib/formatTime';
import { selectSession, useSelectedSession } from '../model/selectedSession';
import {
  addUnsavedSolve,
  changeUnsavedSolve,
  dropUnsavedSolves,
  saveUnsavedSolves,
  useUnsavedSolves,
} from '../model/unsavedSolves';
import { SessionPanel } from './SessionPanel';
import { SessionsDialog } from './SessionsDialog';
import { SolveResult } from './SolveResult';
import styles from './Timer.module.css';
import { TimerScreen } from './TimerScreen';

/** The timer of a signed-in user: every solve is saved in the chosen session. */
export function MemberTimer({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [lastSolve, setLastSolve] = useState<TimedSolve | null>(null);
  // Whether the user answered the failed save of the last solve with Keep result.
  const [kept, setKept] = useState(false);
  const [choosingSession, setChoosingSession] = useState(false);

  const saving = useUnsavedSolves((state) => state.saving);
  const allUnsaved = useUnsavedSolves((state) => state.solves);
  const unsaved = allUnsaved.filter((solve) => solve.user_id === userId);

  const sessions = useQuery(sessionsQuery());
  const chosen = useSelectedSession((state) => (state.userId === userId ? state.sessionId : null));
  // The newest session is the best guess where the user has not chosen one.
  // While the sessions are unknown, solves still go into the chosen one.
  const session = sessions.data?.find(({ id }) => id === chosen) ?? sessions.data?.[0];
  const sessionId = sessions.data ? (session?.id ?? null) : chosen;
  const recent = useQuery({
    ...recentSolvesQuery(sessionId ?? ''),
    enabled: sessionId !== null,
  });

  // Solves left by an earlier visit, such as a tab closed before the answer.
  useEffect(() => {
    void saveUnsavedSolves(queryClient, userId);
  }, [queryClient, userId]);

  async function changePenalty(solve: TimedSolve, penalty: Penalty) {
    if (unsaved.some(({ id }) => id === solve.id)) {
      changeUnsavedSolve(solve.id, { penalty });
    } else {
      try {
        showSavedSolve(queryClient, await updatePenalty(solve.id, penalty));
      } catch {
        toast.error('Penalty not changed', { description: 'Try again in a moment.' });
        return;
      }
    }
    // Another solve may have ended while the server was answering.
    setLastSolve((current) => (current?.id === solve.id ? { ...current, penalty } : current));
  }

  const retry = () => void saveUnsavedSolves(queryClient, userId);

  const lastUnsaved = unsaved.some(({ id }) => id === lastSolve?.id);
  // The failed save of the last solve is reported under its time.
  const unsavedElsewhere = unsaved.length - (lastUnsaved && !kept ? 1 : 0);

  // Without a session it ended before they were loaded, and goes into this one.
  const unsavedHere = unsaved.filter((solve) => (solve.session_id ?? sessionId) === sessionId);
  // A solve whose save went through without an answer is in both lists.
  const saved = (recent.data?.items ?? []).filter(
    (solve) => !unsavedHere.some(({ id }) => id === solve.id),
  );
  const total =
    recent.data &&
    recent.data.pagination.total - recent.data.items.length + saved.length + unsavedHere.length;
  const solves = [...unsavedHere, ...saved]
    .sort((a, b) => Date.parse(b.solved_at) - Date.parse(a.solved_at))
    .slice(0, RECENT_SOLVES);

  let message;
  if (solves.length === 0 && (sessions.isError || recent.isError)) {
    message = (
      <div className={styles.panelError}>
        <StatusMessage tone="error">Your solves could not be loaded.</StatusMessage>
        <Button
          kind="secondary"
          onClick={() => void (sessions.isError ? sessions.refetch() : recent.refetch())}
        >
          Retry
        </Button>
      </div>
    );
  } else if (solves.length === 0 && recent.isPending) {
    message = <p className={styles.empty}>Loading your solves…</p>;
  }

  return (
    <>
      <TimerScreen
        lastSolve={lastSolve}
        paused={choosingSession}
        onSolve={(finished) => {
          const solve = { ...finished, session_id: sessionId };
          setLastSolve(solve);
          setKept(false);
          addUnsavedSolve({ ...solve, user_id: userId });
          void saveUnsavedSolves(queryClient, userId);
        }}
        result={
          lastSolve && (
            <SolveResult
              key={lastSolve.id}
              solve={lastSolve}
              // The request that is under way carries the old penalty.
              disabled={lastUnsaved && saving}
              onPenalty={(penalty) => changePenalty(lastSolve, penalty)}
              status={
                !lastUnsaved ? (
                  <StatusMessage tone="success">
                    Your {formatMeasured(lastSolve)} solve was saved to history.
                  </StatusMessage>
                ) : saving ? (
                  <p role="status" className={styles.saving}>
                    <Spinner /> Saving your solve…
                  </p>
                ) : kept ? (
                  <p role="status" className={styles.saving}>
                    Kept in this browser. It will be saved with your next solve.
                  </p>
                ) : (
                  <StatusMessage tone="error">
                    Your {formatMeasured(lastSolve)} solve was not saved.
                  </StatusMessage>
                )
              }
              actions={
                lastUnsaved &&
                !saving &&
                !kept && (
                  <>
                    <Button kind="secondary" onClick={() => setKept(true)}>
                      Keep result
                    </Button>
                    <Button onClick={retry}>Retry save</Button>
                  </>
                )
              }
            />
          )
        }
        session={
          <SessionPanel
            name={session?.name ?? 'This session'}
            solves={solves}
            total={total}
            isUnsaved={(solve) => !saving && unsavedHere.some(({ id }) => id === solve.id)}
            message={message}
            action={
              <button
                type="button"
                aria-haspopup="dialog"
                className={styles.sessionButton}
                onClick={() => setChoosingSession(true)}
              >
                Sessions
              </button>
            }
            note={
              unsavedElsewhere > 0 &&
              !saving && (
                <div className={styles.unsavedNote}>
                  <StatusMessage tone="error">
                    {unsavedElsewhere === 1
                      ? '1 solve is not saved yet.'
                      : `${unsavedElsewhere} solves are not saved yet.`}
                  </StatusMessage>
                  <Button kind="secondary" onClick={retry}>
                    Retry save
                  </Button>
                </div>
              )
            }
          />
        }
      />
      <SessionsDialog
        open={choosingSession}
        sessions={sessions}
        currentId={sessionId}
        onClose={() => setChoosingSession(false)}
        onSelect={(id) => {
          selectSession(userId, id);
          setChoosingSession(false);
        }}
        onDeleted={(id) => {
          dropUnsavedSolves(id);
          // Its time may belong to the session that is gone.
          setLastSolve(null);
        }}
      />
    </>
  );
}
