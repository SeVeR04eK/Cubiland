import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import {
  accountErrorMessage,
  authApi,
  PASSWORD_MAX_LENGTH,
  useAuthStore,
} from '@/features/identity';
import { subscriptionQuery } from '@/features/premium';
import { ApiError, isUnconfirmed, REQUEST_TIMEOUT_MS, withDeadline } from '@/services/api';
import { useFeature } from '@/services/features';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, Dialog, PasswordField, toast } from '@/shared/ui';

interface DeleteAccountQuestionProps {
  open: boolean;
  onClose: () => void;
}

/** Asks for the password before the account is deleted. */
export function DeleteAccountQuestion({ open, onClose }: DeleteAccountQuestionProps) {
  const formId = useId();
  const navigate = useNavigate();
  const isMounted = useMounted();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [isDeleting, setIsDeleting] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const hasPremium = useFeature('premium');
  const subscription = useQuery({ ...subscriptionQuery(), enabled: hasPremium }).data;
  // Also said while it is not known whether there is one.
  const premium = subscription ? 'your Premium subscription' : 'a Premium subscription';
  const mayPay = hasPremium && subscription !== null;

  function close() {
    // The request cannot be taken back once it is sent.
    if (isDeleting) return;
    setPassword('');
    setError(undefined);
    setFailure(undefined);
    onClose();
  }

  function refuse(message: string) {
    setError(message);
    fieldRef.current?.focus();
  }

  async function finish() {
    // Before the session ends here, or the guard of this page leads to the sign-in.
    if (isMounted()) await navigate('/', { replace: true, flushSync: true });
    useAuthStore.getState().endSession('logout-all');
    toast.success('Your account is deleted');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDeleting) return;
    setFailure(undefined);
    if (!password) {
      refuse('Enter your password.');
      return;
    }

    setIsDeleting(true);
    const request = authApi.deleteAccount(password);
    try {
      await withDeadline(request, REQUEST_TIMEOUT_MS);
    } catch (reason) {
      setIsDeleting(false);
      if (isUnconfirmed(reason)) {
        // The server may still delete it, or have deleted it.
        void request.then(finish, () => useAuthStore.getState().checkSession('logout-all'));
        setFailure(`${accountErrorMessage(reason)} Your account may already be deleted.`);
      } else if (reason instanceof ApiError && reason.status === 400) {
        refuse('This is not your password.');
      } else {
        setFailure(accountErrorMessage(reason));
      }
      return;
    }
    await finish();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Delete your account?"
      description={`Your solves, lessons, stars and coins are deleted with it${mayPay ? `, and ${premium} ends at once` : ''}. This cannot be undone.`}
      status={failure ? { tone: 'error', message: failure } : undefined}
      actions={
        <>
          <Button
            kind="destructive"
            type="submit"
            form={formId}
            loading={isDeleting}
            loadingLabel="Deleting"
          >
            Delete account
          </Button>
          <Button kind="secondary" disabled={isDeleting} onClick={close}>
            Keep it
          </Button>
        </>
      }
    >
      <form id={formId} noValidate style={{ marginTop: 16 }} onSubmit={handleSubmit}>
        <PasswordField
          ref={fieldRef}
          data-autofocus
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          readOnly={isDeleting}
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
