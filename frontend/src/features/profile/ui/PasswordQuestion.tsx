import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react';

import { accountErrorMessage, PASSWORD_MAX_LENGTH } from '@/features/identity';
import { ApiError } from '@/services/api';
import { Button, Dialog, PasswordField } from '@/shared/ui';

interface PasswordQuestionProps {
  title: string;
  description: ReactNode;
  submitLabel: string;
  /** What is happening, such as "Connecting". */
  loadingLabel: string;
  submit: (password: string) => Promise<void>;
  /** A message for an answer that is about something else than the password. */
  explain?: (error: unknown) => string | undefined;
  onClose: () => void;
}

/** Asks for the password before something about signing in is changed. */
export function PasswordQuestion({
  title,
  description,
  submitLabel,
  loadingLabel,
  submit,
  explain,
  onClose,
}: PasswordQuestionProps) {
  const formId = useId();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [isPending, setIsPending] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);

  function refuse(message: string) {
    setError(message);
    fieldRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    setFailure(undefined);
    if (!password) {
      refuse(t`Enter your password.`);
      return;
    }

    setIsPending(true);
    try {
      await submit(password);
      onClose();
    } catch (reason) {
      setIsPending(false);
      if (reason instanceof ApiError && reason.status === 400)
        refuse(t`This is not your password.`);
      else setFailure(explain?.(reason) ?? accountErrorMessage(reason));
    }
  }

  return (
    <Dialog
      open
      onClose={() => !isPending && onClose()}
      title={title}
      description={description}
      status={failure ? { tone: 'error', message: failure } : undefined}
      actions={
        <>
          <Button type="submit" form={formId} loading={isPending} loadingLabel={loadingLabel}>
            {submitLabel}
          </Button>
          <Button kind="secondary" disabled={isPending} onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
        </>
      }
    >
      <form id={formId} noValidate style={{ marginTop: 16 }} onSubmit={handleSubmit}>
        <PasswordField
          ref={fieldRef}
          data-autofocus
          label={t`Password`}
          name="password"
          autoComplete="current-password"
          value={password}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          readOnly={isPending}
          error={error}
          onChange={(event) => {
            setPassword(event.target.value);
            setError(undefined);
          }}
        />
      </form>
    </Dialog>
  );
}
