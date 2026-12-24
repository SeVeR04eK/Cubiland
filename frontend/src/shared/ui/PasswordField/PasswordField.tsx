import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

import { TextField, type TextFieldProps } from '../TextField/TextField';
import styles from './PasswordField.module.css';

export type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'trailing'>;

/** TextField for passwords, with a button that shows or hides the value. */
export function PasswordField({ label, disabled, ...rest }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <TextField
      {...rest}
      label={label}
      disabled={disabled}
      type={visible ? 'text' : 'password'}
      // Shown as text, a password must still not be corrected or capitalized.
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          className={styles.toggle}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          disabled={disabled}
          onClick={() => setVisible((value) => !value)}
        >
          <Icon aria-hidden="true" size={20} />
        </button>
      }
    />
  );
}
