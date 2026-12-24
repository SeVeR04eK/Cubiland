import { useEffect, useRef } from 'react';
import { type To, useLocation, useNavigate } from 'react-router';

/** The state of a dialog that was opened from its page, which is one step back. */
interface DialogState {
  fromPage?: boolean;
}

/** For the links that open the dialog. */
export const FROM_PAGE: DialogState = { fromPage: true };

/**
 * For a dialog that has its own address, such as /statistics/history/:solveId. The
 * function closes it: with a step back, or by going to the page when the
 * address was opened directly.
 */
export function useDialogRoute(page: To): () => void {
  const { key, state } = useLocation();
  const navigate = useNavigate();
  // Going back takes a moment. A second click on Close must not go further.
  const goingBack = useRef(false);
  useEffect(() => {
    goingBack.current = false;
  }, [key]);

  return () => {
    if ((state as DialogState | null)?.fromPage) {
      if (goingBack.current) return;
      goingBack.current = true;
      void navigate(-1);
    } else {
      void navigate(page, { replace: true, preventScrollReset: true });
    }
  };
}
