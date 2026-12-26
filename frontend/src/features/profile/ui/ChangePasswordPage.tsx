import { useMutation, useQuery } from '@tanstack/react-query';
import { type FormEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import {
  accountErrorMessage,
  accountQuery,
  authApi,
  type CurrentUser,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_REFUSED,
  PASSWORD_SAVED,
  pictureOf,
  useAuthStore,
  validateNewPassword,
} from '@/features/identity';
import { ApiError, isUnconfirmed, REQUEST_TIMEOUT_MS, withDeadline } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, LinkButton, PasswordField, StatusMessage, toast } from '@/shared/ui';

import accountStyles from './AccountPage.module.css';
import styles from './EditProfilePage.module.css';
import { ProfileMat } from './ProfileMat';

interface PasswordErrors {
  current?: string;
  next?: string;
}

/** Replaces the password of a user who still knows it. */
export function ChangePasswordPage() {
  usePageTitle('Change password');
  const user = useAuthStore((state) => state.user);
  return user && <PasswordEditor user={user} />;
}

function PasswordEditor({ user }: { user: CurrentUser }) {
  const navigate = useNavigate();
  const isMounted = useMounted();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [failure, setFailure] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);

  function refuse(found: PasswordErrors) {
    setErrors(found);
    (found.current ? currentRef : nextRef).current?.focus();
  }

  async function finish() {
    // Another account may be signed in here by the time of a late answer.
    if (useAuthStore.getState().user?.id !== user.id) return;
    // Shown before the session ends, or the guard of this page leads to the sign-in.
    if (isMounted()) {
      await navigate(PASSWORD_SAVED.to, {
        replace: true,
        state: PASSWORD_SAVED.state,
        flushSync: true,
      });
    }
    useAuthStore.getState().endSession('logout-all');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setFailure(undefined);
    const found: PasswordErrors = {
      current: current ? undefined : 'Enter your current password.',
      next:
        current && current === next
          ? 'This is your current password. Choose another.'
          : validateNewPassword(next),
    };
    if (found.current || found.next) {
      refuse(found);
      return;
    }

    setIsSaving(true);
    const request = authApi.changePassword(current, next);
    try {
      await withDeadline(request, REQUEST_TIMEOUT_MS);
    } catch (error) {
      setIsSaving(false);
      if (isUnconfirmed(error)) {
        // The server may still save it, or have saved it.
        void request.then(finish, () => useAuthStore.getState().checkSession('logout-all'));
        setFailure(`${accountErrorMessage(error)} Your new password may already be saved.`);
      } else if (error instanceof ApiError && error.status === 400) {
        refuse({ current: 'This is not your current password.' });
      } else if (error instanceof ApiError && error.status === 422) {
        refuse({ next: PASSWORD_REFUSED });
      } else {
        setFailure(accountErrorMessage(error));
      }
      return;
    }
    await finish();
  }

  return (
    <main className={accountStyles.page}>
      <ProfileMat
        isPreview
        name={user.display_name}
        picture={pictureOf(user)}
        username={user.username}
      >
        <p className={styles.note}>
          With a new password you are signed out everywhere. Sign in again on each device you use.
        </p>
      </ProfileMat>
      <div data-ground="sheet" className={accountStyles.sheet}>
        <div>
          <h1 className={styles.title}>Change password</h1>
          <form className={styles.form} noValidate onSubmit={handleSubmit}>
            {failure && (
              <StatusMessage tone="error" boxed>
                {failure}
              </StatusMessage>
            )}
            <PasswordField
              ref={currentRef}
              label="Current password"
              name="current-password"
              autoComplete="current-password"
              value={current}
              maxLength={PASSWORD_MAX_LENGTH}
              required
              readOnly={isSaving}
              error={errors.current}
              onChange={(event) => {
                setCurrent(event.target.value);
                setErrors((shown) => ({ ...shown, current: undefined }));
              }}
            />
            <PasswordField
              ref={nextRef}
              label="New password"
              name="new-password"
              autoComplete="new-password"
              hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
              value={next}
              maxLength={PASSWORD_MAX_LENGTH}
              required
              readOnly={isSaving}
              error={errors.next}
              onChange={(event) => {
                setNext(event.target.value);
                setErrors((shown) => ({ ...shown, next: undefined }));
              }}
            />
            <div className={styles.actions}>
              <Button type="submit" loading={isSaving} loadingLabel="Saving">
                Save password
              </Button>
              <ButtonLink to="/account" kind="secondary">
                Cancel
              </ButtonLink>
            </div>
          </form>
          <ForgottenPassword />
        </div>
      </div>
    </main>
  );
}

/** For someone who is still signed in but does not know the password any more. */
function ForgottenPassword() {
  const email = useQuery(accountQuery()).data?.email;
  const link = useMutation({
    mutationFn: authApi.requestPasswordReset,
    onSuccess: (_, address) =>
      toast.success('We have sent you a link', {
        description: `Open the email to ${address} to choose a new password.`,
      }),
    onError: () =>
      toast.error('The link could not be sent', {
        description: 'Your password has not changed. Try again in a moment.',
      }),
  });
  if (!email) return null;

  return (
    <p className={styles.forgotten}>
      You don’t remember it?{' '}
      <LinkButton
        aria-disabled={link.isPending}
        onClick={() => !link.isPending && link.mutate(email)}
      >
        Get a link by email
      </LinkButton>
      <span role="status" className="visually-hidden">
        {link.isPending && 'Sending the link'}
      </span>
    </p>
  );
}
