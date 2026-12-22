import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { type CurrentUser, useAuthStore } from '@/features/identity';
import { useMounted } from '@/shared/lib/useMounted';
import {
  Button,
  ButtonLink,
  Card,
  ErrorState,
  LoadingState,
  TextArea,
  TextField,
  toast,
  WorkspacePage,
} from '@/shared/ui';

import * as profileApi from '../api/profileApi';
import {
  BIO_MAX_LENGTH,
  PROFILE_FIELDS,
  profileChanges,
  profileErrorMessage,
  type ProfileErrors,
  type ProfileField,
  profileToForm,
  serverProfileErrors,
  validateProfile,
} from '../lib/profileForm';
import styles from './Profile.module.css';

type SubmitState = { kind: 'editing' } | { kind: 'saving' } | { kind: 'failed'; message: string };

/** Changes the username, display name and bio. */
export function EditProfilePage() {
  const user = useAuthStore((state) => state.user);
  if (!user) return null;

  return (
    <WorkspacePage title="Edit profile" subtitle="Update your account information.">
      <ProfileEditor user={user} />
    </WorkspacePage>
  );
}

function ProfileEditor({ user }: { user: CurrentUser }) {
  const navigate = useNavigate();
  const isMounted = useMounted();
  const updateUser = useAuthStore((state) => state.updateUser);
  const [values, setValues] = useState(() => profileToForm(user));
  const [fieldErrors, setFieldErrors] = useState<ProfileErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'editing' });
  // A new object per request, so the field is focused once per attempt.
  const [focusRequest, setFocusRequest] = useState<{ field: ProfileField } | null>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!focusRequest) return;
    const inputs = {
      username: usernameRef.current,
      display_name: displayNameRef.current,
      bio: bioRef.current,
    };
    inputs[focusRequest.field]?.focus();
  }, [focusRequest]);

  const changes = profileChanges(user, values);
  const changed = Object.keys(changes).length > 0;

  function showForm(errors: ProfileErrors) {
    setFieldErrors(errors);
    setSubmit({ kind: 'editing' });
    setFocusRequest({ field: PROFILE_FIELDS.find((field) => errors[field]) ?? 'username' });
  }

  function update(field: ProfileField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed) return;
    const errors = validateProfile(values);
    if (Object.keys(errors).length > 0) {
      showForm(errors);
      return;
    }

    // Someone else may have signed in by the time the server answers.
    const isSignedIn = () => useAuthStore.getState().user?.id === user.id;

    setSubmit({ kind: 'saving' });
    try {
      updateUser(await profileApi.updateProfile(changes));
      if (!isSignedIn()) return;
      toast.success('Your profile changes have been saved.');
      if (isMounted()) await navigate('/account');
    } catch (error) {
      if (!isMounted()) {
        // The form is gone, so say it where the user is now.
        if (isSignedIn()) toast.error(profileErrorMessage(error));
        return;
      }
      const serverErrors = serverProfileErrors(error);
      if (Object.keys(serverErrors).length > 0) showForm(serverErrors);
      else setSubmit({ kind: 'failed', message: profileErrorMessage(error) });
    }
  }

  if (submit.kind === 'saving') {
    return <LoadingState title="Edit profile" description="Saving your profile…" />;
  }
  if (submit.kind === 'failed') {
    return (
      <ErrorState title="Edit profile" message={submit.message} onRetry={() => showForm({})} />
    );
  }

  return (
    <Card as="section" title="Profile information" headingLevel={2} className={styles.narrow}>
      <form className={styles.form} noValidate onSubmit={handleSubmit}>
        <div className={styles.names}>
          <TextField
            ref={usernameRef}
            label="Username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            hint="You can sign in with it. Letters, digits and underscores."
            value={values.username}
            maxLength={30}
            error={fieldErrors.username}
            onChange={(event) => update('username', event.target.value)}
          />
          <TextField
            ref={displayNameRef}
            label="Display username"
            name="display_name"
            autoComplete="nickname"
            hint="The name shown in Cubiland."
            value={values.display_name}
            error={fieldErrors.display_name}
            onChange={(event) => update('display_name', event.target.value)}
          />
        </div>
        <TextArea
          ref={bioRef}
          label="Bio"
          name="bio"
          rows={4}
          placeholder="Your main event, method or goals"
          hint={`Optional, up to ${BIO_MAX_LENGTH} characters.`}
          value={values.bio}
          error={fieldErrors.bio}
          onChange={(event) => update('bio', event.target.value)}
        />
        <div className={styles.actions}>
          <Button type="submit" disabled={!changed}>
            Save changes
          </Button>
          <ButtonLink to="/account" kind="secondary">
            Cancel
          </ButtonLink>
        </div>
      </form>
    </Card>
  );
}
