import { useMemo, useState } from 'react';
import { Link } from 'react-router';

import type { LoginLocationState } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';

import { useUnsavedSolves } from '../model/unsavedSolves';
import { calculateStatistics, fastestOf } from '../model/useSessionStatistics';
import { addVisitorSolve, changeVisitorPenalty, useVisitorSolves } from '../model/visitorSolves';
import { SessionAverages } from './SessionAverages';
import { SessionPanel } from './SessionPanel';
import { SolveResult } from './SolveResult';
import styles from './Timer.module.css';
import { TimerScreen } from './TimerScreen';

const LOGIN_STATE: LoginLocationState = { from: '/timer' };

/** The timer without an account: solves stay in this tab until it is reloaded. */
export function VisitorTimer() {
  const solves = useVisitorSolves((state) => state.solves);
  // Left by a session that ended before its solves were saved.
  const waiting = useUnsavedSolves((state) => state.solves.length);
  const [lastId, setLastId] = useState<string | null>(null);
  const lastSolve = solves.find((solve) => solve.id === lastId) ?? null;

  const decimals = useTimeDecimals();
  const statistics = useMemo(() => calculateStatistics(solves), [solves]);

  const signIn = (
    <Link to="/login" state={LOGIN_STATE} className={styles.link}>
      Sign in
    </Link>
  );

  return (
    <TimerScreen
      lastSolve={lastSolve}
      onSolve={(solve) => {
        addVisitorSolve({ ...solve, session_id: null });
        setLastId(solve.id);
      }}
      result={
        lastSolve && (
          <SolveResult
            key={lastSolve.id}
            solve={lastSolve}
            onPenalty={(penalty) => changeVisitorPenalty(lastSolve.id, penalty)}
          />
        )
      }
      session={
        <SessionPanel
          name="This session"
          solves={solves.toReversed()}
          total={solves.length}
          personalBestId={fastestOf(solves)?.id}
          averages={<SessionAverages statistics={statistics} decimals={decimals} />}
          note={
            <>
              {waiting > 0 && (
                <p>
                  {waiting === 1
                    ? '1 solve from your account is not saved yet. '
                    : `${waiting} solves from your account are not saved yet. `}
                  {signIn} to save {waiting === 1 ? 'it' : 'them'}.
                </p>
              )}
              <p>These times aren&apos;t saved. {signIn} to save your next solves.</p>
            </>
          }
        />
      }
    />
  );
}
