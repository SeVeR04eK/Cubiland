import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import { Button, Dialog } from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { formatMeasured } from '../lib/formatTime';

interface LeaveQuestionProps {
  /** The solve that is lost when the page is left. */
  solve: TimedSolve;
  /**
   * Has to call `leave` once the solve is safe. It returns false when the user
   * has decided something else while the solve was being saved.
   */
  onSave: (leave: () => boolean) => void;
  isSaving?: boolean;
  /** Why the solve could not be saved. */
  failure?: string;
}

/** Asks before the user leaves a solve behind that is stored nowhere. */
export function LeaveQuestion({ solve, onSave, isSaving, failure }: LeaveQuestionProps) {
  const decimals = useTimeDecimals();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname,
  );

  const latest = useRef(blocker);
  useEffect(() => {
    latest.current = blocker;
  });

  function leave() {
    if (latest.current.state !== 'blocked') return false;
    latest.current.proceed();
    return true;
  }

  return (
    <Dialog
      open={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      closeLabel="Stay here"
      title="One solve is not saved"
      description={`If you leave now, ${formatMeasured(solve, decimals)} is lost. Save it first or leave without it.`}
      status={failure ? { tone: 'error', message: failure } : undefined}
      actions={
        <>
          <Button loading={isSaving} loadingLabel="Saving" onClick={() => onSave(leave)}>
            Save and leave
          </Button>
          <Button kind="secondary" onClick={() => blocker.proceed?.()}>
            Leave without it
          </Button>
        </>
      }
    />
  );
}
