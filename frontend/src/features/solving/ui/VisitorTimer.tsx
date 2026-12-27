import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMemo, useState } from 'react';

import type { LoginLocationState } from '@/features/identity';
import { useTimeDecimals, useTimerSettings } from '@/features/settings';
import { USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { ButtonLink, LinkButton, TextLink } from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { calculateStatistics, resultOf } from '../lib/averages';
import { offerUndo } from '../lib/offerUndo';
import { remarkOn, type Standing } from '../lib/remark';
import { useUnsavedSolves } from '../model/unsavedSolves';
import { useGivenScramble } from '../model/useGivenScramble';
import { useScrambles } from '../model/useScrambles';
import { fastestOf } from '../model/useSessionStatistics';
import {
  addVisitorSolve,
  changeVisitorPenalty,
  deleteVisitorSolve,
  useVisitorSolves,
} from '../model/visitorSolves';
import { SessionSheet, SHOWN_SOLVES } from './SessionSheet';
import sheetStyles from './SessionSheet.module.css';
import { SolveResult } from './SolveResult';
import styles from './TimerNote.module.css';
import { TimerScreen } from './TimerScreen';

const FROM_TIMER: LoginLocationState = { from: '/timer' };

/** The averages that a short visit reaches; longer ones appear with their first value. */
const FIRST_METRICS = ['SINGLE', 'MO3', 'AO5'];

/** The timer without an account: solves stay in this tab until it is reloaded. */
export function VisitorTimer() {
  const scrambles = useScrambles(USUAL_PUZZLE, useGivenScramble());
  const solves = useVisitorSolves((state) => state.solves);
  // Left by a session that ended before its solves were saved.
  const waiting = useUnsavedSolves((state) => state.solves.length);
  const decimals = useTimeDecimals();
  const inspects = useTimerSettings().inspection !== 'OFF';
  const isPhone = usePhoneLayout();

  const [last, setLast] = useState<{ id: string; before: Standing } | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  const lastSolve = solves.find(({ id }) => id === last?.id) ?? null;

  const newestFirst = useMemo(() => solves.toReversed(), [solves]);
  const metrics = useMemo(() => calculateStatistics(solves), [solves]);
  const best = fastestOf(solves);
  const total = solves.length;
  const now: Standing = { personalBest: best ? resultOf(best) : null, metrics, total };
  const remark =
    last &&
    lastSolve &&
    remarkOn(resultOf(lastSolve), last.before, now, decimals, lastSolve.scramble);

  function remove(solve: TimedSolve) {
    deleteVisitorSolve(solve.id);
    offerUndo(() => addVisitorSolve(solve));
  }

  return (
    <TimerScreen
      scrambles={scrambles}
      lastSolve={lastSolve}
      isRecord={remark?.kind === 'record'}
      onSolve={(solve) => {
        setLast({ id: solve.id, before: now });
        addVisitorSolve({ ...solve, session_id: null });
      }}
      result={
        lastSolve && (
          <SolveResult
            key={lastSolve.id}
            solve={lastSolve}
            puzzle={USUAL_PUZZLE}
            remark={remark ?? undefined}
            inspects={inspects}
            onPenalty={(penalty) => changeVisitorPenalty(lastSolve.id, penalty)}
            onDelete={() => remove(lastSolve)}
          />
        )
      }
      sheet={
        <SessionSheet
          name={
            <h2 className={sheetStyles.title}>
              <Trans>This visit</Trans>
            </h2>
          }
          solves={newestFirst}
          total={total}
          metrics={metrics.filter(
            ({ metric, current }) => isPhone || current !== null || FIRST_METRICS.includes(metric),
          )}
          lastId={lastSolve?.id}
          isExpanded={showsAll}
          link={
            !isPhone && total > SHOWN_SOLVES ? (
              <LinkButton aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
                {showsAll ? t`Only the last solves` : t`All ${total} solves`}
              </LinkButton>
            ) : undefined
          }
          note={isPhone ? <ShortNote waiting={waiting} /> : <AccountNote waiting={waiting} />}
        />
      }
    />
  );
}

/** Solves of an account whose session ended before they were saved. */
const waitingText = (count: number) =>
  plural(count, {
    one: '# solve from your account waits here.',
    other: '# solves from your account wait here.',
  });

function AccountNote({ waiting }: { waiting: number }) {
  return (
    <section className={styles.note}>
      {waiting > 0 ? (
        <>
          <h3 className={styles.title}>{waitingText(waiting)}</h3>
          <p className={styles.text}>
            {plural(waiting, { one: 'Sign in to save it.', other: 'Sign in to save them.' })}{' '}
            <Trans>
              Times that you make without an account are gone when you reload or close this page.
            </Trans>
          </p>
        </>
      ) : (
        <>
          <h3 className={styles.title}>
            <Trans>These times are not saved</Trans>
          </h3>
          <p className={styles.text}>
            <Trans>
              They are gone when you reload or close this page. With a free account you keep every
              solve and see your progress.
            </Trans>
          </p>
        </>
      )}
      <div className={styles.actions}>
        {waiting > 0 ? (
          <ButtonLink to="/login" state={FROM_TIMER} size="small">
            <Trans>Sign in</Trans>
          </ButtonLink>
        ) : (
          <>
            <ButtonLink to="/register" state={FROM_TIMER} size="small">
              <Trans>Create account</Trans>
            </ButtonLink>
            <TextLink to="/login" state={FROM_TIMER}>
              <Trans>Sign in</Trans>
            </TextLink>
          </>
        )}
      </div>
    </section>
  );
}

/** On a phone the clock needs the room. */
function ShortNote({ waiting }: { waiting: number }) {
  return (
    <p className={styles.shortNote}>
      <span>{waiting > 0 ? waitingText(waiting) : t`These times are not saved.`} </span>
      {waiting > 0 ? (
        <TextLink to="/login" state={FROM_TIMER}>
          <Trans>Sign in</Trans>
        </TextLink>
      ) : (
        <TextLink to="/register" state={FROM_TIMER}>
          <Trans>Create account</Trans>
        </TextLink>
      )}
    </p>
  );
}
