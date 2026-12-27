import { t } from '@lingui/core/macro';
import { type FormEvent, type ReactNode, useRef, useState } from 'react';

import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, StatusMessage, TextField } from '@/shared/ui';

import { validateEmail } from '../lib/registrationValidation';
import styles from './AuthForm.module.css';

interface EmailFormProps {
  initialEmail?: string;
  submitLabel: string;
  /** Asks the server to send an email to this address. */
  send: (email: string) => Promise<unknown>;
  /** Not called if the user has left the page in the meantime. */
  onSent: (email: string) => void;
  explain: (error: unknown) => string;
  /** The line below the button. */
  children?: ReactNode;
}

/** Asks for an address to send a link to. */
export function EmailForm({
  initialEmail = '',
  submitLabel,
  send,
  onSent,
  explain,
  children,
}: EmailFormProps) {
  const isMounted = useMounted();
  const [email, setEmail] = useState(initialEmail);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [sending, setSending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  function reject(message: string) {
    setFieldError(message);
    emailRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setFailure(undefined);
    const invalid = validateEmail(email);
    if (invalid) {
      reject(invalid);
      return;
    }

    setSending(true);
    try {
      await send(email.trim());
      if (isMounted()) onSent(email.trim());
    } catch (error) {
      setSending(false);
      if (error instanceof ApiError && error.status === 422) {
        reject(t`Enter a valid email address.`);
      } else {
        setFailure(explain(error));
      }
    }
  }

  return (
    <>
      <form className={`${styles.form} ${styles.oneField}`} noValidate onSubmit={handleSubmit}>
        {failure && (
          <StatusMessage tone="error" boxed className={styles.alert}>
            {failure}
          </StatusMessage>
        )}
        <div className={styles.fields}>
          <TextField
            ref={emailRef}
            label={t`Email`}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            maxLength={254}
            required
            readOnly={sending}
            error={fieldError}
            onChange={(event) => {
              setEmail(event.target.value);
              setFieldError(undefined);
            }}
          />
        </div>
        <Button
          type="submit"
          fullWidth
          className={styles.submit}
          loading={sending}
          loadingLabel={t`Sending`}
        >
          {submitLabel}
        </Button>
      </form>
      {children && <p className={styles.below}>{children}</p>}
    </>
  );
}
