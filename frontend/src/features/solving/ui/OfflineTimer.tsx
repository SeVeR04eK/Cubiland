import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';

import { useTimerSettings } from '@/features/settings';
import { USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, LinkButton, toast } from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { calculateStatistics } from '../lib/averages';
import { offerUndo } from '../lib/offerUndo';
import { useOfflineTimer } from '../model/offlineTimer';
import {
  addUnsavedSolve,
  changeUnsavedSolve,
  dropUnsavedSolve,
  type UnsavedSolve,
  useUnsavedSolves,
} from '../model/unsavedSolves';
import { useScrambles } from '../model/useScrambles';
import { SessionSheet } from './SessionSheet';
import sheetStyles from './SessionSheet.module.css';
import { OptionalResult, SolveResult } from './SolveResult';
import styles from './TimerNote.module.css';
import { TimerScreen } from './TimerScreen';

/** Whether it is a record is not known here. */
const WAITS = { kind: 'plain', text: t`It waits here until you are connected.` } as const;

interface OfflineTimerProps {
  userId: string;
  /** Asks the server again. Resolves to whether it still cannot be reached. */
  onConnect: () => Promise<boolean>;
}

/**
 * The timer while the server cannot be reached. The solves wait in this browser
 * for their user. How they compare to the earlier ones is not known here.
 */
export function OfflineTimer({ userId, onConnect }: OfflineTimerProps) {
  const session = useOfflineTimer((state) => state.session);
  const puzzle = session?.puzzle ?? USUAL_PUZZLE;
  const scrambles = useScrambles(puzzle);
  const inspects = useTimerSettings().inspection !== 'OFF';
  const waiting = useUnsavedSolves((state) => state.solves);
  const isPhone = usePhoneLayout();

  /** With auto-save off, the last solve is nowhere else until the user keeps it. */
  const [optional, setOptional] = useState<UnsavedSolve | null>(null);
  const [lastId, setLastId] = useState<string | null>(null);
  const [isConnecting, setConnecting] = useState(false);

  const solves = useMemo(
    () =>
      waiting.filter(
        (solve) =>
          solve.user_id === userId &&
          (solve.puzzle ?? USUAL_PUZZLE) === puzzle &&
          solve.session_id === (session?.id ?? null),
      ),
    [waiting, userId, puzzle, session],
  );
  const metrics = useMemo(() => calculateStatistics(solves), [solves]);
  const lastSolve = optional ?? solves.find(({ id }) => id === lastId) ?? null;

  async function connect() {
    // This timer closes with the connection, and the solve would be gone with it.
    if (optional) keep(optional);
    setConnecting(true);
    const isStillOffline = await onConnect();
    setConnecting(false);
    if (isStillOffline) toast.error(t`The server still cannot be reached`);
  }

  const handleReturn = useEffectEvent(() => void connect());
  // Not at once, because the clock may be running.
  useEffect(() => {
    let note: number | null = null;
    const handleOnline = () => {
      note ??= toast.info(t`You are online again`, {
        duration: null,
        action: { label: t`Save your solves`, onSelect: handleReturn },
      });
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      if (note !== null) toast.dismiss(note);
    };
  }, []);

  function keep(solve: UnsavedSolve) {
    addUnsavedSolve(solve);
    setLastId(solve.id);
    setOptional(null);
  }

  function remove(solve: TimedSolve) {
    dropUnsavedSolve(solve.id);
    offerUndo(() => addUnsavedSolve({ ...solve, user_id: userId, puzzle }));
  }

  let result;
  if (optional) {
    result = (
      <OptionalResult
        solve={optional}
        onPenalty={(penalty) => setOptional({ ...optional, penalty })}
        onSave={() => keep(optional)}
      />
    );
  } else if (lastSolve) {
    result = (
      <SolveResult
        key={lastSolve.id}
        solve={lastSolve}
        puzzle={puzzle}
        remark={WAITS}
        inspects={inspects}
        onPenalty={(penalty) => changeUnsavedSolve(lastSolve.id, { penalty })}
        onDelete={() => remove(lastSolve)}
      />
    );
  }

  return (
    <TimerScreen
      puzzle={puzzle}
      scrambles={scrambles}
      lastSolve={lastSolve}
      onSolve={(finished, { auto_save_solves }) => {
        const solve = { ...finished, session_id: session?.id ?? null, user_id: userId, puzzle };
        if (auto_save_solves) keep(solve);
        else setOptional(solve);
      }}
      result={result}
      sheet={
        <SessionSheet
          name={<h2 className={sheetStyles.title}>{session?.name ?? t`Your session`}</h2>}
          solves={solves.toReversed()}
          total={solves.length}
          metrics={metrics}
          lastId={optional ? undefined : lastSolve?.id}
          note={
            isPhone ? (
              <p className={styles.shortNote}>
                <span>
                  <Trans>Without a connection, solves wait here.</Trans>
                </span>
                <LinkButton disabled={isConnecting} onClick={() => void connect()}>
                  <Trans>Connect</Trans>
                </LinkButton>
              </p>
            ) : (
              <section className={styles.note}>
                <h3 className={styles.title}>
                  <Trans>There is no connection</Trans>
                </h3>
                <p className={styles.text}>
                  <Trans>Your solves wait in this browser, also when you close it.</Trans>{' '}
                  {session
                    ? t`Once you are connected, they are saved in ${session.name}.`
                    : t`Once you are connected, they are saved in your newest session.`}
                </p>
                <div className={styles.actions}>
                  <Button
                    size="small"
                    loading={isConnecting}
                    loadingLabel={t`Connecting`}
                    onClick={() => void connect()}
                  >
                    <Trans>Connect</Trans>
                  </Button>
                </div>
              </section>
            )
          }
        />
      }
    />
  );
}
