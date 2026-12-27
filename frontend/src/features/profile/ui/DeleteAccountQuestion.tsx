import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import {
  accountErrorMessage,
  accountQuery,
  authApi,
  GoogleButton,
  PASSWORD_MAX_LENGTH,
  useAuthStore,
} from '@/features/identity';
import { subscriptionQuery } from '@/features/premium';
import { ApiError, isUnconfirmed, REQUEST_TIMEOUT_MS, withDeadline } from '@/services/api';
import { useFeature } from '@/services/features';
import { loadFailure } from '@/shared/lib/loadFailure';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, Dialog, PasswordField, toast } from '@/shared/ui';

interface DeleteAccountQuestionProps {
  open: boolean;
  /** Google has just confirmed who it is, which counts for ten minutes. */
  isOwnerShown: boolean;
  onClose: () => void;
}

/** Asks for the password, or for the Google account in its place, before the account is deleted. */
export function DeleteAccountQuestion({ open, isOwnerShown, onClose }: DeleteAccountQuestionProps) {
  const formId = useId();
  const navigate = useNavigate();
  const isMounted = useMounted();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [isDeleting, setIsDeleting] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const query = useQuery(accountQuery());
  const account = query.data;
  // Without the account, nobody knows what shows that it is the owner.
  const { hasFailed, isRetrying, retry } = loadFailure([query]);
  const hasPassword = account?.has_password ?? !hasFailed;
  const [isShown, setIsShown] = useState(isOwnerShown);
  const needsGoogle = account !== undefined && !hasPassword && !isShown;
  const hasPremium = useFeature('premium');
  const subscription = useQuery({ ...subscriptionQuery(), enabled: hasPremium }).data;
  const problem = hasFailed ? t`Your account did not load. Check your connection.` : failure;
  let loss = t`Your solves, lessons, stars and coins are deleted with it.`;
  if (hasPremium && subscription) {
    loss = t`Your solves, lessons, stars and coins are deleted with it, and your Premium subscription ends at once.`;
  } else if (hasPremium && subscription !== null) {
    // It is not known whether there is one.
    loss = t`Your solves, lessons, stars and coins are deleted with it, and a Premium subscription ends at once.`;
  }
  const texts = [loss, t`This cannot be undone.`];
  if (needsGoogle && account?.google_email) {
    texts.push(t`To show that it is you, go on as ${account.google_email}.`);
  }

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
    toast.success(t`Your account is deleted`);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDeleting) return;
    setFailure(undefined);
    if (hasPassword && !password) {
      refuse(t`Enter your password.`);
      return;
    }

    setIsDeleting(true);
    const request = authApi.deleteAccount(hasPassword ? password : undefined);
    try {
      await withDeadline(request, REQUEST_TIMEOUT_MS);
    } catch (reason) {
      setIsDeleting(false);
      if (isUnconfirmed(reason)) {
        // The server may still delete it, or have deleted it.
        void request.then(finish, () => useAuthStore.getState().checkSession('logout-all'));
        setFailure(`${accountErrorMessage(reason)} ${t`Your account may already be deleted.`}`);
      } else if (reason instanceof ApiError && reason.status === 400) {
        if (hasPassword) refuse(t`This is not your password.`);
        else {
          setIsShown(false);
          setFailure(t`That was another Google account, or it is too long ago. Show it once more.`);
        }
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
      title={t`Delete your account?`}
      description={texts.join(' ')}
      status={problem ? { tone: 'error', message: problem } : undefined}
      actions={
        <>
          {hasFailed ? (
            <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
              <Trans>Load it again</Trans>
            </Button>
          ) : needsGoogle ? (
            <GoogleButton fullWidth purpose="CONFIRM" returnTo="/account" />
          ) : (
            <Button
              kind="destructive"
              type="submit"
              form={formId}
              loading={isDeleting}
              loadingLabel={t`Deleting`}
            >
              <Trans>Delete account</Trans>
            </Button>
          )}
          <Button
            kind="secondary"
            fullWidth={needsGoogle}
            // Without a field, the first button would get it, which deletes at once.
            data-autofocus={!hasPassword || undefined}
            disabled={isDeleting}
            onClick={close}
          >
            <Trans>Keep it</Trans>
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit}>
        {hasPassword && (
          <div style={{ marginTop: 16 }}>
            <PasswordField
              ref={fieldRef}
              data-autofocus
              label={t`Password`}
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
          </div>
        )}
      </form>
    </Dialog>
  );
}
