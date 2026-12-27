import { Trans } from '@lingui/react/macro';
import {
  type CSSProperties,
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { cx } from '@/shared/lib/cx';
import { Button } from '@/shared/ui';

import { fieldWidth } from '../lib/clockParts';
import { type Decimals, formatTime } from '../lib/formatTime';
import { parseTime } from '../lib/parseTime';
import styles from './TypedTime.module.css';

interface TypedTimeProps {
  /** Stands in the field until the next time is typed: the last one. */
  atRest: string;
  /** Yellow, for a personal best. */
  isRecord?: boolean;
  decimals: Decimals;
  onSave: (durationMs: number) => void;
  /** What stands below while nothing is typed. */
  children: ReactNode;
}

/** A field in the place of the clock, for a time that was measured somewhere else. */
export function TypedTime({
  atRest,
  isRecord = false,
  decimals,
  onSave,
  children,
}: TypedTimeProps) {
  const id = useId();
  const fieldRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [isRefused, setIsRefused] = useState(false);
  const durationMs = parseTime(text);
  const isEmpty = text.trim() === '';

  useEffect(() => fieldRef.current?.focus({ preventScroll: true }), []);

  function save(event: SubmitEvent) {
    event.preventDefault();
    fieldRef.current?.focus();
    if (isEmpty) return;
    if (durationMs === null) {
      setIsRefused(true);
      return;
    }
    setText('');
    onSave(durationMs);
  }

  return (
    <>
      <form
        id={id}
        noValidate
        className={styles.place}
        style={{ '--clock-width': fieldWidth((text || atRest).padEnd(4, '0')) } as CSSProperties}
        onSubmit={save}
      >
        <label htmlFor={`${id}-time`} className="visually-hidden">
          <Trans>Time</Trans>
        </label>
        <input
          ref={fieldRef}
          id={`${id}-time`}
          // The keyboard with digits and a point.
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={12}
          placeholder={atRest}
          value={text}
          aria-invalid={isRefused || undefined}
          aria-describedby={isEmpty ? undefined : `${id}-reading`}
          className={cx(styles.field, isRecord && styles.record)}
          onChange={(event) => {
            setText(event.target.value);
            setIsRefused(false);
          }}
        />
      </form>
      {isEmpty ? (
        children
      ) : (
        <div id={`${id}-reading`} className={styles.reading}>
          {durationMs !== null ? (
            // What it was read as, because a time can be typed without the point.
            <Button type="submit" form={id}>
              <Trans>
                Save{' '}
                {formatTime(
                  durationMs,
                  durationMs % 10 > 0 ? 3 : (Math.max(decimals, 2) as Decimals),
                )}
              </Trans>
            </Button>
          ) : (
            <p role={isRefused ? 'alert' : undefined} className={cx(isRefused && styles.refused)}>
              <Trans>Write it like 12.34 or 1:02.45.</Trans>
            </p>
          )}
        </div>
      )}
    </>
  );
}
