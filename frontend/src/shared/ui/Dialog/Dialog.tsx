import { X } from 'lucide-react';
import {
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { cx } from '@/shared/lib/cx';
import { lockScroll } from '@/shared/lib/scrollLock';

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
  closeLabel?: string;
  /** Whether a close button stands beside the title. */
  closeButton?: boolean;
  className?: string;
}

type DialogContent = Pick<DialogProps, 'title' | 'description' | 'status' | 'actions' | 'children'>;

/**
 * Modal dialog built on the native <dialog> element: showModal() traps
 * focus, makes the page inert and returns focus to the opener on close.
 * The open prop stays the source of truth; Escape and backdrop clicks only
 * request closing through onClose. While the dialog fades out it keeps the
 * content it had, even if the parent has none left.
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
  closeButton = true,
  className,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [lastContent, setLastContent] = useState<DialogContent>();
  const content = open ? { title, description, status, actions, children } : lastContent;
  const contentRef = useRef(content);
  const titleId = useId();
  const descriptionId = useId();
  // Whether the current press began on the backdrop, so a drag that starts
  // inside the dialog and ends outside it does not close it.
  const pressOnBackdrop = useRef(false);

  useEffect(() => {
    if (open) contentRef.current = content;
  });

  // A layout effect, so that the closing dialog is never painted empty.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      return lockScroll();
    }
    if (!dialog.open) return;

    let cancelled = false;
    dialog.close();
    const animations = dialog.getAnimations?.() ?? [];
    if (animations.length === 0) return;
    setLastContent(contentRef.current);
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!cancelled) setLastContent(undefined);
    });
    return () => {
      cancelled = true;
    };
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
      data-ground="sheet"
      className={cx(styles.dialog, className)}
      aria-labelledby={titleId}
      aria-describedby={content?.description ? descriptionId : undefined}
      onCancel={handleCancel}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onClose={handleClose}
    >
      {content && (
        <>
          <div className={styles.heading}>
            <h2 id={titleId} className={styles.title}>
              {content.title}
            </h2>
            {closeButton && (
              <IconButton
                label={closeLabel}
                variant="ghost"
                icon={<X size={20} />}
                className={styles.close}
                onClick={onClose}
              />
            )}
          </div>
          {content.description && (
            <p id={descriptionId} className={styles.description}>
              {content.description}
            </p>
          )}
          {content.children}
          {content.status && (
            <StatusMessage tone={content.status.tone} className={styles.status}>
              {content.status.message}
            </StatusMessage>
          )}
          {content.actions && <div className={styles.actions}>{content.actions}</div>}
        </>
      )}
    </dialog>
  );
}
