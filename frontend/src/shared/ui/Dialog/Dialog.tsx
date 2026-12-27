import { t } from '@lingui/core/macro';
import { X } from 'lucide-react';
import {
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { cx } from '@/shared/lib/cx';
import { lockScroll } from '@/shared/lib/scrollLock';
import { usePresence } from '@/shared/lib/usePresence';

import { IconButton } from '../IconButton/IconButton';
import { StatusMessage, type StatusTone } from '../StatusMessage/StatusMessage';
import styles from './Dialog.module.css';

export interface DialogProps {
  open: boolean;
  /**
   * Called on the close button, Escape, a click on the backdrop and any
   * native close while open, such as a form with method="dialog".
   */
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Explicit outcome shown above the actions, e.g. after a failed request. */
  status?: { tone: StatusTone; message: ReactNode };
  /** Buttons. The first one does what the title says. */
  actions?: ReactNode;
  children?: ReactNode;
  /**
   * Names the close button. Only a sheet always shows one. Another dialog needs
   * it when none of its actions just closes it; the button then shows while it
   * has the focus, for people who can neither press Escape nor click beside it.
   */
  closeLabel?: string;
  /** Rises from the foot of a phone instead, and leaves the page above it as it is. */
  sheet?: boolean;
  className?: string;
}

/**
 * Modal dialog built on the native <dialog> element: showModal() traps
 * focus, makes the page inert and returns focus to the opener on close.
 * The open prop stays the source of truth; Escape and backdrop clicks only
 * request closing through onClose. While the dialog fades out it keeps the
 * content it had, even if the parent has none left. An element with
 * data-autofocus gets the focus instead of the first control.
 */
export function Dialog(props: DialogProps) {
  const { open, onClose, sheet = false, className } = props;
  const { ref: dialogRef, present } = usePresence<HTMLDialogElement>(open);
  // The same elements stay on the page while it closes, so a field in the
  // dialog also keeps what was typed in it.
  const [lastOpen, setLastOpen] = useState(props);
  if (open && lastOpen !== props) setLastOpen(props);
  const { title, description, status, actions, children, closeLabel } = open ? props : lastOpen;
  const titleId = useId();
  const descriptionId = useId();
  // Whether the current press began on the backdrop, so a drag that starts
  // inside the dialog and ends outside it does not close it.
  const pressOnBackdrop = useRef(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
      }
      return lockScroll();
    }
    if (dialog.open) dialog.close();
  }, [open, dialogRef]);

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    // Escape: let the parent decide instead of closing behind its back.
    event.preventDefault();
    onClose();
  }

  function isBackdropEvent(event: MouseEvent<HTMLDialogElement>) {
    // The dialog's padding is part of the element, so only a pointer event
    // outside its box, on the backdrop, targets the dialog itself with
    // these coordinates.
    if (event.target !== event.currentTarget) return false;
    const rect = event.currentTarget.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  }

  function handleMouseDown(event: MouseEvent<HTMLDialogElement>) {
    pressOnBackdrop.current = isBackdropEvent(event);
  }

  function handleClick(event: MouseEvent<HTMLDialogElement>) {
    const startedOnBackdrop = pressOnBackdrop.current;
    pressOnBackdrop.current = false;
    if (startedOnBackdrop && isBackdropEvent(event)) onClose();
  }

  function handleClose() {
    // A native close the parent did not ask for, e.g. a method="dialog"
    // form. The effect's own close() runs once open is false, so it is
    // skipped here.
    if (open) onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      data-ground="sheet"
      className={cx(styles.dialog, sheet && styles.sheet, className)}
      aria-labelledby={titleId}
      aria-describedby={present && description ? descriptionId : undefined}
      onCancel={handleCancel}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onClose={handleClose}
    >
      {present && (
        <>
          <div className={styles.heading}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {sheet && (
              <IconButton
                label={closeLabel ?? t`Close`}
                variant="ghost"
                icon={<X size={24} />}
                className={styles.close}
                onClick={onClose}
              />
            )}
          </div>
          {description && (
            <p id={descriptionId} className={styles.description}>
              {description}
            </p>
          )}
          {children}
          {status && (
            <StatusMessage tone={status.tone} className={styles.status}>
              {status.message}
            </StatusMessage>
          )}
          {actions && <div className={styles.actions}>{actions}</div>}
          {closeLabel && !sheet && (
            <IconButton
              label={closeLabel}
              variant="ghost"
              icon={<X size={20} />}
              className={styles.quietClose}
              onClick={onClose}
            />
          )}
        </>
      )}
    </dialog>
  );
}
