import { t } from '@lingui/core/macro';

import { toast } from '@/shared/ui';

let offer: number | undefined;

/** Says that a solve is deleted, and offers to bring it back. Only the last one can be. */
export function offerUndo(undo: () => void): void {
  endUndo();
  offer = toast.success(t`Solve deleted`, { action: { label: t`Undo`, onSelect: undo } });
}

/** Takes the offer away, because the user has gone on to something else. */
export function endUndo(): void {
  if (offer !== undefined) toast.dismiss(offer);
  offer = undefined;
}
