import { useBlocker } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import { Button, Dialog } from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { formatMeasured } from '../lib/formatTime';

interface LeaveQuestionProps {
  /** The solve that is lost when the page is left. */
  solve: TimedSolve;
  onSave: () => void;
}

/** Asks before the user leaves a solve behind that is stored nowhere. */
export function LeaveQuestion({ solve, onSave }: LeaveQuestionProps) {
  const decimals = useTimeDecimals();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname,
  );

  return (
    <Dialog
      open={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      closeLabel="Stay here"
      title="One solve is not saved"
      description={`If you leave now, ${formatMeasured(solve, decimals)} is lost. Save it first or leave without it.`}
      actions={
        <>
          <Button
            onClick={() => {
              onSave();
              blocker.proceed?.();
            }}
          >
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
