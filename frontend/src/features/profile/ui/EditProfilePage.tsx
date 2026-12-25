import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { type CurrentUser, DISPLAY_NAME_MAX_LENGTH, useAuthStore } from '@/features/identity';
import { useMounted } from '@/shared/lib/useMounted';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, TextArea, TextField, toast, useFailureMessage } from '@/shared/ui';

import * as profileApi from '../api/profileApi';
import {
  BIO_MAX_LENGTH,
  PROFILE_FIELDS,
  profileChanges,
  type ProfileErrors,
  type ProfileField,
  type ProfileFailure,
  profileFailure,
  profileToForm,
  serverProfileErrors,
  validateProfile,
} from '../lib/profileForm';
import accountStyles from './AccountPage.module.css';
import styles from './EditProfilePage.module.css';
import { ProfileMat } from './ProfileMat';

type SubmitState =
  { kind: 'editing' } | { kind: 'saving' } | { kind: 'failed'; message: ProfileFailure };

/** Changes the name, the username and what the user says about themself. */
export function EditProfilePage() {
  usePageTitle('Edit profile');
  const user = useAuthStore((state) => state.user);
  return user && <ProfileEditor user={user} />;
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
  const nameRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!focusRequest) return;
    const inputs = {
      display_name: nameRef.current,
      username: usernameRef.current,
      bio: bioRef.current,
    };
    inputs[focusRequest.field]?.focus();
  }, [focusRequest]);

  const changes = profileChanges(user, values);
  const changed = Object.keys(changes).length > 0;
  const isSaving = submit.kind === 'saving';

  function showForm(errors: ProfileErrors) {
    setFieldErrors(errors);
    setSubmit({ kind: 'editing' });
    const field = PROFILE_FIELDS.find((name) => errors[name]);
    if (field) setFocusRequest({ field });
  }

  function update(field: ProfileField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    // What failed was an earlier version of the changes.
    setSubmit({ kind: 'editing' });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  async function save() {
    if (!changed || isSaving) return;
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
      toast.success('Profile saved');
      if (isMounted()) await navigate('/account');
    } catch (error) {
      const message = profileFailure(error);
      if (!isMounted()) {
        // The form is gone, so say it where the user is now.
        if (isSignedIn()) toast.error(message.title, { description: message.description });
        return;
      }
      const serverErrors = serverProfileErrors(error);
      if (Object.keys(serverErrors).length > 0) showForm(serverErrors);
      else setSubmit({ kind: 'failed', message });
    }
  }

  const failure = submit.kind === 'failed' ? submit.message : undefined;
  useFailureMessage(failure ?? { title: '' }, failure !== undefined, () => void save());

  // Without a name there is no new picture yet.
  const name = values.display_name.trim() || user.display_name;
  return (
    <main className={accountStyles.page}>
      <ProfileMat
        isPreview
        name={name}
        username={values.username.trim().toLowerCase() || user.username}
      >
        <p className={styles.note}>
          Your picture is a cube face made from your name. A new name turns it into a new face.
        </p>
      </ProfileMat>
      <div data-ground="sheet" className={accountStyles.sheet}>
        <div>
          <h1 className={styles.title}>Edit profile</h1>
          <form className={styles.form} noValidate onSubmit={handleSubmit}>
            <TextField
              ref={nameRef}
              label="Name"
              name="display_name"
              autoComplete="nickname"
              hint={`Shown next to your picture. Up to ${DISPLAY_NAME_MAX_LENGTH} characters.`}
              value={values.display_name}
              readOnly={isSaving}
              error={fieldErrors.display_name}
              onChange={(event) => update('display_name', event.target.value)}
            />
            <TextField
              ref={usernameRef}
              label="Username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              hint="3 to 30 letters, digits or underscores. You can also sign in with it."
              value={values.username}
              maxLength={30}
              readOnly={isSaving}
              error={fieldErrors.username}
              onChange={(event) => update('username', event.target.value)}
            />
            <TextArea
              ref={bioRef}
              label="About you"
              name="bio"
              count={`${[...values.bio.trim()].length} of ${BIO_MAX_LENGTH}`}
              value={values.bio}
              readOnly={isSaving}
              error={fieldErrors.bio}
              onChange={(event) => update('bio', event.target.value)}
            />
            <div className={styles.actions}>
              <Button type="submit" disabled={!changed} loading={isSaving} loadingLabel="Saving">
                Save changes
              </Button>
              <ButtonLink to="/account" kind="secondary">
                Cancel
              </ButtonLink>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
