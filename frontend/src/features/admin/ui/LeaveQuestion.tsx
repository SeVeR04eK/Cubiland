import { Button, Dialog } from '@/shared/ui';

import type { useUnsavedChanges } from '../model/useUnsavedChanges';

export function LeaveQuestion({
  isOpen,
  onStay,
  onLeave,
}: ReturnType<typeof useUnsavedChanges>['question']) {
  return (
    <Dialog
      open={isOpen}
      onClose={onStay}
      title="Leave without saving?"
      description="What you have written since the last time you saved is lost then."
      actions={
        <>
          <Button kind="destructive" onClick={onLeave}>
            Leave without saving
          </Button>
          <Button kind="secondary" onClick={onStay}>
            Keep writing
          </Button>
        </>
      }
    />
  );
}
