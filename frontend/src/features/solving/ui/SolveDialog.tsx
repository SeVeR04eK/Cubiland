import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type CSSProperties, useState } from 'react';
import { flushSync } from 'react-dom';

import { useTimeDecimals } from '@/features/settings';
import { ApiError } from '@/services/api';
import { Button, Dialog, StatusMessage } from '@/shared/ui';

import { forgetSolve, showChangedSolve, solveQuery } from '../api/queries';
import { deleteSolve, updatePenalty } from '../api/solvingApi';
import type { Penalty, Solve } from '../api/types';
import { formatDateTime } from '../lib/formatDate';
import { formatMeasured, formatResult } from '../lib/formatTime';
import { changeUnsavedSolve, dropUnsavedSolve } from '../model/unsavedSolves';
import { PenaltyButtons } from './PenaltyButtons';
import { PersonalBestBadge } from './PersonalBestBadge';
import styles from './SolveDialog.module.css';

const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;

interface SolveDialogProps {
  /** The solve to show; the dialog is closed without one. */
  solveId: string | undefined;
  /** The solve, if the history has loaded it already. */
  listed: Solve | undefined;
  sessionNames: Map<string, string>;
  /** The fastest of all the user's solves; unknown while it loads. */
  personalBestId: string | undefined;
  onClose: () => void;
  onDeleted: () => void;
}

/** What happened to the solve on screen. Another solve starts from the beginning. */
interface View {
  solveId: string | undefined;
  step: 'details' | 'delete' | 'deleted';
  /** Whether the last change failed. */
  failed: boolean;
}

const opened = (solveId: string | undefined): View => ({
  solveId,
  step: 'details',
  failed: false,
});

/** A solve in full, where its penalty can be corrected and the solve deleted. */
export function SolveDialog({
  solveId,
  listed,
  sessionNames,
  personalBestId,
  onClose,
  onDeleted,
}: SolveDialogProps) {
  const queryClient = useQueryClient();
  const decimals = useTimeDecimals();
  const [view, setView] = useState(opened(solveId));
  if (view.solveId !== solveId) setView(opened(solveId));

  const open = solveId !== undefined && view.step !== 'deleted';
  const query = useQuery({ ...solveQuery(solveId ?? ''), enabled: open && !listed });
  const solve = listed ?? (isMissing(query.error) ? undefined : query.data);

  /** Only while the same solve is on screen: Back can leave it at any time. */
  function show(id: string, step: View['step'], failed = false) {
    setView((current) => (current.solveId === id ? { solveId: id, step, failed } : current));
  }

  const changePenalty = useMutation({
    mutationFn: ({ solve, penalty }: { solve: Solve; penalty: Penalty }) =>
      updatePenalty(solve.id, penalty),
    onMutate: ({ solve }) => show(solve.id, 'details'),
    onSuccess: (changed) => {
      changeUnsavedSolve(changed.id, { penalty: changed.penalty });
      showChangedSolve(queryClient, changed);
    },
    onError: (error, { solve }) => {
      // Deleted meanwhile: loading it again shows that.
      if (isMissing(error)) forgetSolve(queryClient, solve);
      else show(solve.id, 'details', true);
    },
  });

  const remove = useMutation({
    mutationFn: async ({ id }: Solve) => {
      try {
        await deleteSolve(id);
      } catch (error) {
        // Already deleted, for example in another tab.
        if (!isMissing(error)) throw error;
      }
    },
    onMutate: ({ id }) => show(id, 'delete'),
    onSuccess: (_, deleted) => {
      // Closed first, because there is no solve to show any more. Closing also
      // returns the focus to the solve's link, before onDeleted moves it on.
      flushSync(() => show(deleted.id, 'deleted'));
      dropUnsavedSolve(deleted.id);
      forgetSolve(queryClient, deleted);
      if (deleted.id === solveId) onDeleted();
    },
    onError: (_, { id }) => show(id, 'delete', true),
  });
  const busy = changePenalty.isPending || remove.isPending;

  function close() {
    // A request cannot be taken back once it is sent.
    if (!busy) onClose();
  }

  if (!solve) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="Solve details"
        actions={
          <>
            <Button
              kind={query.isError && !isMissing(query.error) ? 'secondary' : 'primary'}
              onClick={onClose}
            >
              Back to history
            </Button>
            {query.isError && !isMissing(query.error) && (
              <Button onClick={() => void query.refetch()}>Retry</Button>
            )}
          </>
        }
      >
        {isMissing(query.error) ? (
          <p role="status" className={styles.message}>
            This solve could not be found.
          </p>
        ) : query.isError ? (
          <StatusMessage tone="error">This solve could not be loaded.</StatusMessage>
        ) : (
          <p role="status" className={styles.message}>
            Loading the solve…
          </p>
        )}
      </Dialog>
    );
  }

  const result = formatResult(solve, decimals);

  if (view.step === 'delete') {
    return (
      <Dialog
        open={open}
        onClose={close}
        title="Delete solve?"
        description={
          <>
            {result} · {formatDateTime(solve.solved_at, ', ')}
            <br />
            Delete this solve from your history? This cannot be undone.
          </>
        }
        status={
          view.failed
            ? { tone: 'error', message: 'The solve was not deleted. Try again in a moment.' }
            : undefined
        }
        actions={
          <>
            <Button
              kind="secondary"
              autoFocus
              disabled={busy}
              onClick={() => show(solve.id, 'details')}
            >
              Cancel
            </Button>
            <Button
              kind="destructive"
              loading={busy}
              loadingLabel="Deleting…"
              onClick={() => remove.mutate(solve)}
            >
              Confirm delete
            </Button>
          </>
        }
      />
    );
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Solve details"
      status={
        view.failed
          ? {
              tone: 'error',
              message: 'Your change was not saved. The existing solve is unchanged.',
            }
          : undefined
      }
      actions={
        <Button kind="destructive" disabled={busy} onClick={() => show(solve.id, 'delete')}>
          Delete solve
        </Button>
      }
    >
      <div>
        <p className={styles.time} style={{ '--characters': result.length } as CSSProperties}>
          {result}
          {solve.id === personalBestId && <PersonalBestBadge />}
        </p>
        {solve.penalty !== 'NONE' && (
          <p className={styles.message}>
            {solve.penalty === 'DNF' ? 'Did not finish' : 'With 2 seconds added'}. The timer stopped
            at {formatMeasured(solve, decimals)}.
          </p>
        )}
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>Recorded at</dt>
          <dd>{formatDateTime(solve.solved_at)}</dd>
        </div>
        {sessionNames.has(solve.session_id) && (
          <div>
            <dt>Session</dt>
            <dd>{sessionNames.get(solve.session_id)}</dd>
          </div>
        )}
        {solve.scramble && (
          <div>
            <dt>Scramble</dt>
            <dd className={styles.scramble}>{solve.scramble}</dd>
          </div>
        )}
        <div>
          <dt>Penalty</dt>
          <dd>
            <PenaltyButtons
              penalty={solve.penalty}
              disabled={busy}
              onChange={(penalty) => changePenalty.mutate({ solve, penalty })}
            />
          </dd>
        </div>
      </dl>
    </Dialog>
  );
}
