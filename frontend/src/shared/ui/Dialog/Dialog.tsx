import { X } from 'lucide-react';
import {
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useId,
  useRef,
} from 'react';

import { cx } from '@/shared/lib/cx';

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
  /** Buttons, secondary first and primary last. */
  actions?: ReactNode;
  children?: ReactNode;
  closeLabel?: string;
  className?: string;
}

/**
 * Modal dialog built on the native <dialog> element: showModal() traps
 * focus, makes the page inert and returns focus to the opener on close.
 * The open prop stays the source of truth; Escape and backdrop clicks only
 * request closing through onClose.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  status,
  actions,
  children,
  closeLabel = 'Close',
  className,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  // Whether the current press began on the backdrop, so a drag that starts
  // inside the dialog and ends outside it does not close it.
  const pressOnBackdrop = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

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
      className={cx(styles.dialog, className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={handleCancel}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onClose={handleClose}
    >
      {open && (
        <>
          <div className={styles.heading}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            <IconButton
              label={closeLabel}
              variant="ghost"
              icon={<X size={20} />}
              onClick={onClose}
            />
          </div>
          {description && (
            <p id={descriptionId} className={styles.description}>
              {description}
            </p>
          )}
          {children}
          {status && <StatusMessage tone={status.tone}>{status.message}</StatusMessage>}
          {actions && <div className={styles.actions}>{actions}</div>}
        </>
      )}
    </dialog>
  );
}
