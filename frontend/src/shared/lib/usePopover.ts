import { type FocusEvent, type RefObject, useEffect, useId, useRef, useState } from 'react';

import { type Presence, usePresence } from './usePresence';

interface Popover {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** For the element around the button and the popover. */
  rootRef: RefObject<HTMLDivElement | null>;
  /** For the same element: the keyboard has left it, so nothing must cover the page. */
  handleBlur: (event: FocusEvent) => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
  id: string;
  presence: Presence<HTMLDivElement>;
}

/** Something that hangs from a button until the user does anything elsewhere. */
export function usePopover(): Popover {
  const [open, setOpen] = useState(false);
  const presence = usePresence<HTMLDivElement>(open);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    // On the document, because Safari does not focus a button that is clicked.
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function handleBlur(event: FocusEvent) {
    if (event.relatedTarget && !rootRef.current?.contains(event.relatedTarget)) setOpen(false);
  }

  return { open, setOpen, rootRef, handleBlur, toggleRef, id, presence };
}
