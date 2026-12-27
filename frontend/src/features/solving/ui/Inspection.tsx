import { Trans } from '@lingui/react/macro';
import { X } from 'lucide-react';
import { type CSSProperties, useEffect, useState } from 'react';

import { cx } from '@/shared/lib/cx';
import { Button } from '@/shared/ui';

import { ForKeyboard, ForTouch } from './Hints';
import styles from './Inspection.module.css';

/** The last ones are red. */
const LAST_SECONDS = 3;

interface SecondStickersProps {
  /** When the inspection began, on the clock of performance.now(). */
  from: number;
  seconds: number;
  /** Keeps their place while only the time is shown. */
  hidden: boolean;
}

/** One sticker for each second of the inspection; used ones turn grey. */
export function SecondStickers({ from, seconds, hidden }: SecondStickersProps) {
  const used = useSecondsSince(from);
  return (
    <div
      aria-hidden="true"
      className={cx(styles.stickers, hidden && styles.hidden)}
      style={{ '--count': seconds } as CSSProperties}
    >
      {Array.from({ length: seconds }, (_, index) => (
        <span
          key={index}
          className={cx(
            styles.sticker,
            index >= seconds - LAST_SECONDS && styles.last,
            index < used && styles.used,
          )}
        />
      ))}
    </div>
  );
}

function useSecondsSince(from: number): number {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let timer = setTimeout(function tick() {
      const passed = performance.now() - from;
      const whole = Math.max(0, Math.floor(passed / 1000));
      setSeconds(whole);
      timer = setTimeout(tick, (whole + 1) * 1000 - passed);
    });
    return () => clearTimeout(timer);
  }, [from]);

  return seconds;
}

interface InspectionNotesProps {
  /** What a judge would call out now. */
  call: string | null;
  hidden: boolean;
  onCancel: () => void;
}

/** What stands below the seconds: the judge's call, what to do, and a way out. */
export function InspectionNotes({ call, hidden, onCancel }: InspectionNotesProps) {
  return (
    <div className={cx(styles.notes, hidden && styles.hidden)}>
      <p role="status" className={styles.call}>
        {call}
      </p>
      <p className={styles.hint}>
        <ForKeyboard>
          <Trans>Hold the spacebar when your cross is planned.</Trans>
        </ForKeyboard>
        <ForTouch>
          <Trans>Hold anywhere when your cross is planned.</Trans>
        </ForTouch>
      </p>
      <Button
        kind="secondary"
        size="small"
        icon={<X size={18} />}
        className={styles.cancel}
        onClick={onCancel}
      >
        <Trans>Cancel</Trans>
      </Button>
    </div>
  );
}
