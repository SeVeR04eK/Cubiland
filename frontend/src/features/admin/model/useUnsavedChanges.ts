import { useEffect, useRef } from 'react';
import { useBlocker, useNavigate } from 'react-router';

/** Asks before the page is left with text that is not saved. */
export function useUnsavedChanges(isChanged: boolean) {
  const navigate = useNavigate();
  const isLeaving = useRef(false);
  const blocker = useBlocker(() => isChanged && !isLeaving.current);

  // Lets the browser ask as well, before the tab is closed or loaded again.
  useEffect(() => {
    if (!isChanged) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isChanged]);

  return {
    /** Goes on without a question, after the text was saved or deleted. */
    leaveTo: (path: string) => {
      isLeaving.current = true;
      void navigate(path, { replace: true });
    },
    /** For the dialog `LeaveQuestion`. */
    question: {
      isOpen: blocker.state === 'blocked',
      onStay: () => blocker.reset?.(),
      onLeave: () => blocker.proceed?.(),
    },
  };
}
