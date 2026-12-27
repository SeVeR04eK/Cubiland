import { t } from '@lingui/core/macro';
import { useEffect, useEffectEvent } from 'react';

import { toast } from './toastStore';

interface FailureMessage {
  title: string;
  description?: string;
  /** "Try again" by default. */
  retryLabel?: string;
}

/** Shows a message for as long as the page has a failure that matters. */
export function useFailureMessage(
  { title, description, retryLabel = t`Try again` }: FailureMessage,
  hasFailed: boolean,
  retry: () => void,
): void {
  const tryAgain = useEffectEvent(retry);
  useEffect(() => {
    if (!hasFailed) return;
    const id = toast.error(title, {
      description,
      action: { label: retryLabel, onSelect: () => tryAgain() },
    });
    return () => toast.dismiss(id);
  }, [title, description, retryLabel, hasFailed]);
}
