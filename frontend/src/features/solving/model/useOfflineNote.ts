import { t } from '@lingui/core/macro';
import { useEffect, useEffectEvent } from 'react';

import { toast } from '@/shared/ui';

/** Says that new solves wait while there is no connection, and reports when it is back. */
export function useOfflineNote(onOnline: () => void): void {
  const handleOnline = useEffectEvent(onOnline);

  useEffect(() => {
    let note: number | null = null;
    function show() {
      note ??= toast.info(t`You are offline. New solves wait here.`, { duration: null });
    }
    function hide() {
      if (note !== null) toast.dismiss(note);
      note = null;
    }
    function handleReturn() {
      hide();
      handleOnline();
    }

    if (!navigator.onLine) show();
    window.addEventListener('offline', show);
    window.addEventListener('online', handleReturn);
    return () => {
      window.removeEventListener('offline', show);
      window.removeEventListener('online', handleReturn);
      hide();
    };
  }, []);
}
