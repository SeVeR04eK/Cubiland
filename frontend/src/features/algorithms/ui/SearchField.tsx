import { t } from '@lingui/core/macro';
import { Search, X } from 'lucide-react';
import { useRef } from 'react';

import styles from './SearchField.module.css';

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** For a field that someone has just opened. */
  autoFocus?: boolean;
}

/** Finds cases by their name or by some of their moves. */
export function SearchField({ value, onChange, autoFocus }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <form
      role="search"
      className={styles.field}
      onSubmit={(event) => {
        // The cases are already there; this only puts the keyboard of a phone away.
        event.preventDefault();
        input.current?.blur();
      }}
    >
      <Search aria-hidden="true" size={20} className={styles.icon} />
      <input
        ref={input}
        type="search"
        aria-label={t`Name or moves`}
        placeholder={t`Name or moves`}
        value={value}
        maxLength={80}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className={styles.input}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label={t`Clear the search`}
          className={styles.clear}
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <X aria-hidden="true" size={18} />
        </button>
      )}
    </form>
  );
}
