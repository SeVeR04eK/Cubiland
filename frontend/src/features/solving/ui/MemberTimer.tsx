import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { timerSettingsQuery, useTimeDecimals, useTimerSettings } from '@/features/settings';
import { type Puzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import {
  LinkButton,
  Skeleton,
  StatusMessage,
  TextLink,
  toast,
  useFailureMessage,
} from '@/shared/ui';

import type { Penalty, TimedSolve } from '../api/types';
import { resultOf } from '../lib/averages';
import { offerUndo } from '../lib/offerUndo';
import { remarkOn, type Standing } from '../lib/remark';
import { changePenalty } from '../model/changePenalty';
import { deleteSolve, restoreSolve } from '../model/deleteSolve';
import { rememberSession } from '../model/offlineTimer';
import { selectSession } from '../model/selectedSession';
import {
  addUnsavedSolve,
  dropUnsavedSolve,
  saveUnsavedSolves,
  useUnsavedSolves,
} from '../model/unsavedSolves';
import { useGivenScramble } from '../model/useGivenScramble';
import { useMemberSolves } from '../model/useMemberSolves';
import { useOfflineNote } from '../model/useOfflineNote';
import { useOpenGoals } from '../model/useOpenGoals';
import { useScrambles } from '../model/useScrambles';
import { LeaveQuestion } from './LeaveQuestion';
import { SessionPicker } from './SessionPicker';
import { Sessions } from './Sessions';
import { SessionSheet } from './SessionSheet';
import styles from './SessionSheet.module.css';
import { OptionalResult, SolveResult, UnsavedResult } from './SolveResult';
import { TimerScreen } from './TimerScreen';

/** The solve that has just ended. */
interface LastSolve {
  solve: TimedSolve;
  puzzle: Puzzle;
  /** How the user stood before it, to tell what is new about it. */
  before: Standing;
  /** With auto-save off it waits until the user saves it, and is nowhere else. */
  isOptional: boolean;
  /** Undo brings it back, unless another solve has taken its place. */
  isDeleted?: boolean;
}

/**
 * The timer of a signed-in user. Solves are saved in the chosen session, each
 * one as it ends or, with auto-save off, only those the user wants to keep.
 */
export function MemberTimer({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const given = useGivenScramble();
  const isPhone = usePhoneLayout();
  const decimals = useTimeDecimals();
  const inspects = useTimerSettings().inspection !== 'OFF';
  const settings = useQuery(timerSettingsQuery());

  const [latest, setLast] = useState<LastSolve | null>(null);
  const [sessionsIntent, setSessionsIntent] = useState<'new' | 'change' | null>(null);
  const [retrying, setRetrying] = useState(false);
  const nameRef = useRef<HTMLDivElement>(null);

  const isSaving = useUnsavedSolves((state) => state.saving);
  const member = useMemberSolves(userId);
  const { sessions, session, sessionId, solves, unsaved, total, metrics, personalBest, failed } =
    member;
  const { puzzle } = member;
  const scrambles = useScrambles(puzzle, given);
  const { goals, solvesToday } = useOpenGoals(puzzle);
  const now: Standing = {
    personalBest: personalBest && personalBest.time,
    metrics,
    total,
    goals,
    solvesToday: solvesToday === undefined ? undefined : solvesToday + unsaved.length,
  };
  // The list knows more about it, such as the session that it was saved in.
  const listed = solves.find(({ id }) => id === latest?.solve.id);
  const last =
    latest === null || latest.isDeleted ? null : { ...latest, solve: listed ?? latest.solve };

  // Solves left by an earlier visit, such as a tab closed before the answer.
  useEffect(() => {
    void saveUnsavedSolves(queryClient, userId);
  }, [queryClient, userId]);
  useOfflineNote(() => void saveUnsavedSolves(queryClient, userId));

  // For the timer without a connection.
  useEffect(() => {
    if (session) rememberSession(userId, session);
  }, [userId, session]);

  // The scramble that the page was opened with is one of the 3×3×3.
  const isWaiting = useRef(given !== undefined);
  useEffect(() => {
    if (!isWaiting.current || !sessions.data) return;
    isWaiting.current = false;
    const fitting = sessions.data.find((item) => item.puzzle === USUAL_PUZZLE);
    if (puzzle !== USUAL_PUZZLE && fitting) selectSession(userId, fitting);
  }, [puzzle, sessions.data, userId]);

  function save({ solve, puzzle }: Pick<LastSolve, 'solve' | 'puzzle'>) {
    addUnsavedSolve({ ...solve, user_id: userId, puzzle });
    void saveUnsavedSolves(queryClient, userId);
  }

  async function retry() {
    setRetrying(true);
    await saveUnsavedSolves(queryClient, userId);
    setRetrying(false);
  }

  const isLast = (id: string) => (current: LastSolve | null) => current?.solve.id === id;
  /** Unless another solve has ended in the meantime. */
  const changeLast = (id: string, change: (current: LastSolve) => LastSolve) =>
    setLast((current) => (current && isLast(id)(current) ? change(current) : current));

  async function setPenalty({ solve, isOptional }: LastSolve, penalty: Penalty) {
    const show = (value: Penalty) =>
      changeLast(solve.id, (current) => ({
        ...current,
        solve: { ...current.solve, penalty: value },
      }));
    show(penalty);
    if (isOptional) return;
    if (await changePenalty(queryClient, { ...solve, user_id: userId }, penalty)) return;
    show(solve.penalty);
    toast.error(t`The penalty could not be changed`);
  }

  async function remove({ solve }: LastSolve) {
    try {
      await deleteSolve(queryClient, solve);
    } catch {
      toast.error(t`The solve could not be deleted`);
      return;
    }
    changeLast(solve.id, (current) => ({ ...current, isDeleted: true }));
    async function undo() {
      try {
        await restoreSolve(queryClient, solve);
        changeLast(solve.id, (current) => ({ ...current, isDeleted: false }));
      } catch {
        toast.error(t`The solve could not be restored`, {
          action: { label: t`Try again`, onSelect: () => void undo() },
        });
      }
    }
    offerUndo(() => void undo());
  }

  function closeSessions() {
    setSessionsIntent(null);
    // The sheet of the timer returns with the name that led to the sessions.
    if (!isPhone) requestAnimationFrame(() => nameRef.current?.querySelector('button')?.focus());
  }

  function choose(id: string) {
    const chosen = sessions.data?.find((item) => item.id === id);
    if (chosen && id !== sessionId) {
      selectSession(userId, chosen);
      // Its time belongs to the other session. One that is not saved stays.
      setLast((current) => (current?.isOptional ? current : null));
    }
    closeSessions();
  }

  const lastSolve = last?.solve ?? null;
  const isLastUnsaved = failed.some(({ id }) => id === lastSolve?.id);
  const others = failed.length - (isLastUnsaved ? 1 : 0);
  useFailureMessage(
    {
      title: plural(others, {
        one: '# solve is not saved yet',
        other: '# solves are not saved yet',
      }),
      retryLabel: t`Save again`,
    },
    others > 0 && !retrying,
    () => void retry(),
  );
  useFailureMessage(
    {
      title: t`Your timer settings could not be loaded`,
      description: t`The timer uses the usual ones.`,
    },
    settings.isLoadingError,
    () => void settings.refetch(),
  );
  useFailureMessage(
    { title: t`Some averages could not be loaded` },
    member.lacksAverages,
    member.reloadAverages,
  );

  const isHere = (last?.solve.session_id ?? sessionId) === sessionId;
  const remark =
    last && isHere && !last.isOptional
      ? remarkOn(resultOf(last.solve), last.before, now, decimals, last.solve.scramble)
      : undefined;

  let result;
  if (last?.isOptional) {
    result = (
      <OptionalResult
        solve={last.solve}
        onPenalty={(penalty) => void setPenalty(last, penalty)}
        onSave={() => {
          setLast({ ...last, isOptional: false });
          save(last);
        }}
      />
    );
  } else if (last && isLastUnsaved) {
    result = (
      <UnsavedResult
        saving={isSaving}
        onSave={() => void retry()}
        onThrowAway={() => {
          dropUnsavedSolve(last.solve.id);
          setLast(null);
        }}
      />
    );
  } else if (last) {
    result = (
      <SolveResult
        key={last.solve.id}
        solve={last.solve}
        puzzle={last.puzzle}
        remark={remark}
        inspects={inspects}
        onPenalty={(penalty) => void setPenalty(last, penalty)}
        onDelete={() => remove(last)}
      />
    );
  }

  const isAway = sessionsIntent !== null && !isPhone;
  return (
    <>
      <TimerScreen
        hasSettings
        puzzle={puzzle}
        scrambles={scrambles}
        lastSolve={lastSolve}
        isRecord={remark?.kind === 'record'}
        paused={sessionsIntent !== null && isPhone}
        isChoosing={sessionsIntent !== null && isPhone}
        onSolve={(finished, { auto_save_solves }) => {
          const solve = { ...finished, session_id: sessionId };
          setLast({ solve, puzzle, before: now, isOptional: !auto_save_solves });
          if (auto_save_solves) save({ solve, puzzle });
          // Those the user asked for earlier, but not this one.
          else void saveUnsavedSolves(queryClient, userId);
        }}
        result={result}
        sheet={
          <>
            {!isAway && (
              <SessionSheet
                hasDetails
                name={
                  session && sessions.data ? (
                    <div ref={nameRef} className={styles.name}>
                      <SessionPicker
                        sessions={sessions.data}
                        current={session}
                        total={total}
                        onSelect={choose}
                        onManage={setSessionsIntent}
                      />
                    </div>
                  ) : member.hasFailedToLoad ? (
                    <h2 className={styles.title}>
                      <Trans>Your session</Trans>
                    </h2>
                  ) : (
                    <Skeleton width={120} height={24} />
                  )
                }
                solves={solves}
                total={total}
                metrics={metrics}
                personalBestId={personalBest?.id}
                lastId={last?.isOptional ? undefined : lastSolve?.id}
                unsavedIds={failed.map(({ id }) => id)}
                link={
                  total ? (
                    <TextLink to={`/statistics/history${sessionId ? `?session=${sessionId}` : ''}`}>
                      {plural(total, { one: 'See this solve', other: 'All # solves' })}
                    </TextLink>
                  ) : undefined
                }
                failure={
                  member.hasFailedToLoad && total === undefined ? (
                    <div className={styles.failure}>
                      <StatusMessage tone="error">
                        <Trans>Your solves could not be loaded.</Trans>
                      </StatusMessage>
                      <LinkButton onClick={member.reload}>
                        <Trans>Try again</Trans>
                      </LinkButton>
                    </div>
                  ) : undefined
                }
              />
            )}
            <Sessions
              intent={sessionsIntent}
              sessions={sessions}
              currentId={sessionId}
              onClose={closeSessions}
              onSelect={choose}
              onDeleted={(id) =>
                setLast((current) => (current?.solve.session_id === id ? null : current))
              }
            />
          </>
        }
      />
      {last?.isOptional && (
        <LeaveQuestion
          solve={last.solve}
          onSave={(leave) => {
            setLast({ ...last, isOptional: false });
            save(last);
            leave();
          }}
        />
      )}
    </>
  );
}
