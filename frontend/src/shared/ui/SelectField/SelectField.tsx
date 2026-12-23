import { ChevronDown } from 'lucide-react';
import { useId } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './SelectField.module.css';

export interface SelectFieldProps<Value extends string | number> {
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  className?: string;
}

/** Labeled choice of one option, on the native `<select>`. */
export function SelectField<Value extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: SelectFieldProps<Value>) {
  const id = useId();

  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.control}>
        <select
          id={id}
          className={styles.select}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            const chosen = options[event.target.selectedIndex];
            if (chosen) onChange(chosen.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" size={20} className={styles.chevron} />
      </div>
    </div>
  );
}
