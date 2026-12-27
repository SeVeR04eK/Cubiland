import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useState } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { formatResult, type Solve } from '@/features/solving';
import { formatDayAndTime } from '@/shared/lib/formatDate';
import { Button, Dialog } from '@/shared/ui';

interface DeleteQuestionProps {
  solve: Solve | null;
  sessionName: string | undefined;
  /** Rejects when the solve could not be deleted. */
  onDelete: (solve: Solve) => Promise<void>;
  onClose: () => void;
}

/** Asks before a solve is deleted. */
export function DeleteQuestion({ solve, sessionName, onDelete, onClose }: DeleteQuestionProps) {
  const decimals = useTimeDecimals();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  function close() {
    // A request cannot be taken back once it is sent.
    if (deleting) return;
    setFailed(false);
    onClose();
  }

  async function confirm(asked: Solve) {
    setDeleting(true);
    setFailed(false);
    try {
      await onDelete(asked);
    } catch {
      setFailed(true);
    }
    setDeleting(false);
  }

  return (
    <Dialog
      open={solve !== null}
      onClose={close}
      title={t`Delete this solve?`}
      description={
        solve &&
        `${[formatResult(solve, decimals), sessionName, formatDayAndTime(solve.solved_at)].filter(Boolean).join(', ')}. ` +
          t`Your averages are worked out again without it.`
      }
      status={
        failed
          ? { tone: 'error', message: t`The solve could not be deleted. Try again.` }
          : undefined
      }
      actions={
        <>
          <Button
            kind="destructive"
            loading={deleting}
            loadingLabel={t`Deleting`}
            onClick={() => solve && void confirm(solve)}
          >
            <Trans>Delete solve</Trans>
          </Button>
          <Button data-autofocus kind="secondary" disabled={deleting} onClick={close}>
            <Trans>Keep it</Trans>
          </Button>
        </>
      }
    />
  );
}
