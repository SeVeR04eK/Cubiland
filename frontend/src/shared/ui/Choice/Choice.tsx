import { useId, useLayoutEffect, useRef } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Choice.module.css';

export interface ChoiceProps<Value extends string | number> {
  /** Accessible name. The visible name stands beside the choice. */
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  /** Id of a text that explains the choice. */
  describedBy?: string;
  className?: string;
}

/**
 * A choice between two to four short values. A dark copy of the row lies on
 * top, cut to the selected value, and the cut slides to the next one.
 */
export function Choice<Value extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled,
  describedBy,
  className,
}: ChoiceProps<Value>) {
  const name = useId();
  const rowRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const index = options.findIndex((option) => option.value === value);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const selected = selectedRef.current;
    if (!row || !selected) return;

    function cut() {
      const option = row?.querySelectorAll('label')[index];
      if (!row || !selected || !option || !row.offsetWidth) return;
      const { offsetLeft: left, offsetTop: top } = option;
      const right = row.offsetWidth - left - option.offsetWidth;
      const bottom = row.offsetHeight - top - option.offsetHeight;
      selected.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px round 6px)`;
    }
    cut();
    // The options get wider or narrower once the font has loaded.
    const observer = window.ResizeObserver ? new ResizeObserver(cut) : undefined;
    for (const element of [row, ...row.querySelectorAll('label')]) observer?.observe(element);
    return () => observer?.disconnect();
  }, [index, options]);

  return (
    <div
      ref={rowRef}
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      className={cx(styles.choice, className)}
    >
      {options.map((option) => (
        <label key={option.value} className={styles.option}>
          <input
            type="radio"
            name={name}
            className={styles.input}
            checked={option.value === value}
            disabled={disabled}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
      <div ref={selectedRef} aria-hidden="true" className={styles.selected}>
        {options.map((option) => (
          <span key={option.value} className={styles.option} data-label={option.label} />
        ))}
      </div>
    </div>
  );
}
