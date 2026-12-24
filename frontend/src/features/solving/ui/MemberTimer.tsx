import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { timerSettingsQuery, useTimeDecimals } from '@/features/settings';
import { cx } from '@/shared/lib/cx';
import { Button, Spinner, StatusMessage, toast } from '@/shared/ui';

import { recentSolvesQuery, showSavedSolve } from '../api/queries';
import { updatePenalty } from '../api/solvingApi';
import type { Penalty, TimedSolve } from '../api/types';
import { byNewest } from '../lib/averages';
import { formatMeasured } from '../lib/formatTime';
import { selectSession } from '../model/selectedSession';
import {
  addUnsavedSolve,
  changeUnsavedSolve,
  dropUnsavedSolves,
  saveUnsavedSolves,
  useUnsavedSolves,
} from '../model/unsavedSolves';
import { useCurrentSession } from '../model/useCurrentSession';
import { useSessionStatistics } from '../model/useSessionStatistics';
import { SessionAverages } from './SessionAverages';
import { SessionPanel } from './SessionPanel';
import { SessionsDialog } from './SessionsDialog';
import { SolveResult } from './SolveResult';
import styles from './Timer.module.css';
import { TimerScreen } from './TimerScreen';
import { TimerTabs } from './TimerTabs';
import { UnsavedNote } from './UnsavedNote';

/** Two rows of five in the session panel. */
const SHOWN_SOLVES = 10;

/**
 * The timer of a signed-in user. Solves are saved in the chosen session, each
 * one as it ends or, with auto-save off, only those the user wants to keep.
 */
export function MemberTimer({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [lastSolve, setLastSolve] = useState<TimedSolve | null>(null);
  // Whether the user answered the failed save of the last solve with Keep result.
  const [kept, setKept] = useState(false);
  // Whether the last solve still waits for Save solve, because auto-save is off.
  const [unrequested, setUnrequested] = useState(false);
  const [choosingSession, setChoosingSession] = useState(false);

  const saving = useUnsavedSolves((state) => state.saving);
  const allUnsaved = useUnsavedSolves((state) => state.solves);
  const unsaved = useMemo(
    () => allUnsaved.filter((solve) => solve.user_id === userId),
    [allUnsaved, userId],
  );

  const decimals = useTimeDecimals();
  const settings = useQuery(timerSettingsQuery());

  const { sessions, session, sessionId } = useCurrentSession(userId);
  const recent = useQuery({
    ...recentSolvesQuery(sessionId ?? ''),
    enabled: sessionId !== null,
  });

  // Solves left by an earlier visit, such as a tab closed before the answer.
  useEffect(() => {
    void saveUnsavedSolves(queryClient, userId);
  }, [queryClient, userId]);

  async function changePenalty(solve: TimedSolve, penalty: Penalty) {
    if (unrequested) {
      // Not sent anywhere yet.
    } else if (unsaved.some(({ id }) => id === solve.id)) {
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

  function save(solve: TimedSolve) {
    setUnrequested(false);
    setKept(false);
    addUnsavedSolve({ ...solve, user_id: userId });
    void saveUnsavedSolves(queryClient, userId);
  }

  const retry = () => void saveUnsavedSolves(queryClient, userId);

  const lastUnsaved = unsaved.some(({ id }) => id === lastSolve?.id);
  // The failed save of the last solve is reported under its time.
  const unsavedElsewhere = unsaved.length - (lastUnsaved && !kept ? 1 : 0);

  // Without a session it ended before they were loaded, and goes into this one.
  const unsavedHere = useMemo(
    () => unsaved.filter((solve) => (solve.session_id ?? sessionId) === sessionId),
    [unsaved, sessionId],
  );
  // A solve whose save went through without an answer is in both lists.
  const saved = (recent.data?.items ?? []).filter(
    (solve) => !unsavedHere.some(({ id }) => id === solve.id),
  );
  const total =
    recent.data &&
    recent.data.pagination.total - recent.data.items.length + saved.length + unsavedHere.length;
  const solves = [...unsavedHere, ...saved].sort(byNewest).slice(0, SHOWN_SOLVES);

  const {
    statistics,
    personalBestId,
    failed,
    retry: retryStatistics,
  } = useSessionStatistics({
    sessionId,
    recent: recent.data,
    unsavedHere,
    unsaved,
  });

  const settingsNote = settings.isLoadingError && (
    <div className={styles.unsavedNote}>
      <StatusMessage tone="error">
        Your timer settings could not be loaded. The timer uses the defaults.
      </StatusMessage>
      <Button kind="secondary" onClick={() => void settings.refetch()}>
        Load settings
      </Button>
    </div>
  );
  const unsavedNote = unsavedElsewhere > 0 && !saving && (
    <UnsavedNote count={unsavedElsewhere} onRetry={retry} />
  );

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
        tabs={<TimerTabs />}
        paused={choosingSession}
        onSolve={(finished, { auto_save_solves }) => {
          const solve = { ...finished, session_id: sessionId };
          setLastSolve(solve);
          if (auto_save_solves) {
            save(solve);
          } else {
            setUnrequested(true);
            // Those the user asked for earlier, but not this one.
            retry();
          }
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
                unrequested ? (
                  <p role="status" className={styles.saving}>
                    Not saved. Your next solve replaces it.
                  </p>
                ) : (
                  lastUnsaved &&
                  (saving ? (
                    <p role="status" className={cx(styles.saving, styles.slow)}>
                      <Spinner /> Saving your solve…
                    </p>
                  ) : kept ? (
                    <p role="status" className={styles.saving}>
                      Kept in this browser. It will be saved with your next solve.
                    </p>
                  ) : (
                    <StatusMessage tone="error">
                      Your {formatMeasured(lastSolve, decimals)} solve was not saved.
                    </StatusMessage>
                  ))
                )
              }
              actions={
                unrequested ? (
                  <Button onClick={() => save(lastSolve)}>Save solve</Button>
                ) : (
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
            personalBestId={personalBestId}
            averages={
              statistics && (
                <SessionAverages
                  statistics={statistics}
                  decimals={decimals}
                  onRetry={failed ? retryStatistics : undefined}
                />
              )
            }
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
              (settingsNote || unsavedNote) && (
                <>
                  {settingsNote}
                  {unsavedNote}
                </>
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
          // Its time may belong to the session that is gone. A solve that waits
          // for Save solve is nowhere else, so it goes only with its own session.
          if (!unrequested || lastSolve?.session_id === id) setLastSolve(null);
        }}
      />
    </>
  );
}
