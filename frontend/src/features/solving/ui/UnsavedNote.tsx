import { Button, StatusMessage } from '@/shared/ui';

import styles from './Timer.module.css';

interface UnsavedNoteProps {
  /** How many solves wait in this browser. */
  count: number;
  onRetry: () => void;
}

/** Says that solves are not saved yet, and sends them again on request. */
export function UnsavedNote({ count, onRetry }: UnsavedNoteProps) {
  return (
    <div className={styles.unsavedNote}>
      <StatusMessage tone="error">
        {count === 1 ? '1 solve is not saved yet.' : `${count} solves are not saved yet.`}
      </StatusMessage>
      <Button kind="secondary" onClick={onRetry}>
        Retry save
      </Button>
    </div>
  );
}
