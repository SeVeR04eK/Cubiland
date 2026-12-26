import { useState } from 'react';

import { Button, Dialog } from '@/shared/ui';

import type { StatusAction } from '../api/adminApi';
import type { PublicationStatus } from '../api/types';

interface StatusActionsProps {
  /** What it is, as in "Publish this lesson". */
  kind: 'course' | 'lesson';
  status: PublicationStatus;
  isDeletable: boolean;
  /** What is lost with it, for the question before it is deleted. */
  deleteText: string;
  canPublish?: boolean;
  canWithdraw?: boolean;
  disabled?: boolean;
  onPublish: () => void;
  onWithdraw: (action: Exclude<StatusAction, 'publish'>) => void;
  onDelete: () => void;
}

/** What can be done with the status of a course or lesson: whatever it leads to next. */
export function StatusActions({
  kind,
  status,
  isDeletable,
  deleteText,
  canPublish = true,
  canWithdraw = true,
  disabled,
  onPublish,
  onWithdraw,
  onDelete,
}: StatusActionsProps) {
  const [question, setQuestion] = useState<'withdraw' | 'delete'>();
  const close = () => setQuestion(undefined);
  const answer = (act: () => void) => () => {
    close();
    act();
  };

  return (
    <>
      {status === 'PUBLISHED' && (
        <Button
          kind="secondary"
          size="small"
          disabled={disabled || !canWithdraw}
          onClick={() => setQuestion('withdraw')}
        >
          Take offline
        </Button>
      )}
      {status !== 'PUBLISHED' && (
        <Button
          kind="secondary"
          size="small"
          disabled={disabled || !canPublish}
          onClick={onPublish}
        >
          Publish
        </Button>
      )}
      {status === 'ARCHIVED' && (
        <Button
          kind="secondary"
          size="small"
          disabled={disabled}
          onClick={() => onWithdraw('unpublish')}
        >
          Make it a draft
        </Button>
      )}
      {status === 'DRAFT' &&
        (isDeletable ? (
          <Button
            kind="secondary"
            size="small"
            disabled={disabled}
            onClick={() => setQuestion('delete')}
          >
            Delete
          </Button>
        ) : (
          <Button
            kind="secondary"
            size="small"
            disabled={disabled}
            onClick={() => onWithdraw('archive')}
          >
            Archive
          </Button>
        ))}
      <Dialog
        open={question === 'withdraw'}
        onClose={close}
        closeLabel="Keep it online"
        title={`Take this ${kind} offline?`}
        description="Nobody can open it then. What people have finished in it stays saved, and you can publish it again."
        actions={
          <>
            <Button onClick={answer(() => onWithdraw('unpublish'))}>Make it a draft</Button>
            <Button kind="secondary" onClick={answer(() => onWithdraw('archive'))}>
              Archive it
            </Button>
          </>
        }
      />
      <Dialog
        open={question === 'delete'}
        onClose={close}
        title={`Delete this ${kind}?`}
        description={deleteText}
        actions={
          <>
            <Button kind="destructive" onClick={answer(onDelete)}>
              Delete {kind}
            </Button>
            <Button kind="secondary" onClick={close}>
              Keep it
            </Button>
          </>
        }
      />
    </>
  );
}
