import { fieldMessage } from '@/shared/lib/fieldMessage';
import { t } from '@lingui/core/macro';

import { type CurrentUser, DISPLAY_NAME_MAX_LENGTH, validateUsername } from '@/features/identity';
import { ApiError } from '@/services/api';

import type { ProfileChanges } from '../api/profileApi';

export interface ProfileForm {
  username: string;
  display_name: string;
  bio: string;
}

export type ProfileField = keyof ProfileForm;
export type ProfileErrors = Partial<Record<ProfileField, string>>;

/** From the top of the form to its foot. */
export const PROFILE_FIELDS: ProfileField[] = ['display_name', 'username', 'bio'];
/** The backend's limit, counted in characters rather than UTF-16 units. */
export const BIO_MAX_LENGTH = 500;

export function profileToForm(user: CurrentUser): ProfileForm {
  return { username: user.username, display_name: user.display_name, bio: user.bio ?? '' };
}

export function validateProfile(form: ProfileForm): ProfileErrors {
  const errors: ProfileErrors = {};
  const usernameError = validateUsername(form.username);
  if (usernameError) errors.username = usernameError;

  const displayName = form.display_name.trim();
  if (!displayName) errors.display_name = t`Enter a name.`;
  else if ([...displayName].length > DISPLAY_NAME_MAX_LENGTH) {
    errors.display_name = t`Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`;
  }

  if ([...form.bio.trim()].length > BIO_MAX_LENGTH) {
    errors.bio = t`Use at most ${BIO_MAX_LENGTH} characters.`;
  }
  return errors;
}

/** Only what changed, so that an edit made elsewhere is not overwritten. */
export function profileChanges(user: CurrentUser, form: ProfileForm): ProfileChanges {
  const changes: ProfileChanges = {};
  // The backend stores usernames in lower case.
  const username = form.username.trim().toLowerCase();
  const displayName = form.display_name.trim();
  const bio = form.bio.trim() || null;
  if (username !== user.username) changes.username = username;
  if (displayName !== user.display_name) changes.display_name = displayName;
  if (bio !== user.bio) changes.bio = bio;
  return changes;
}

/** The fields a rejected update names, if it names any. */
export function serverProfileErrors(error: unknown): ProfileErrors {
  if (!(error instanceof ApiError)) return {};
  if (error.status === 409) return { username: t`This username is already taken.` };
  const errors: ProfileErrors = {};
  for (const field of PROFILE_FIELDS) {
    const message = fieldMessage(error, field);
    if (message) errors[field] = message;
  }
  return errors;
}

export interface ProfileFailure {
  title: string;
  description?: string;
}

/** What to say when no field is to blame, or none that the form knows. */
export function profileFailure(error: unknown): ProfileFailure {
  if (error instanceof ApiError && error.isNetworkError) {
    // The answer may have been lost after the changes were saved.
    return {
      title: t`The server did not confirm your changes`,
      description: t`Check your connection, then try again.`,
    };
  }
  return {
    title: t`The profile could not be saved`,
    description:
      error instanceof ApiError && error.status === 422 ? t`Look at the fields again.` : undefined,
  };
}
