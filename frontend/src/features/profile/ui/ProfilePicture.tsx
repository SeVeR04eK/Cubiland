import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { type ChangeEvent, useRef, useState } from 'react';

import { type CurrentUser, useAuthStore } from '@/features/identity';
import { openPicture, PICTURE_TYPES } from '@/shared/lib/pictureFile';
import { Button, StatusMessage, toast } from '@/shared/ui';

import * as profileApi from '../api/profileApi';
import { pictureFailure } from '../lib/pictureFailure';
import { CropDialog } from './CropDialog';
import formStyles from './EditProfilePage.module.css';
import styles from './ProfilePicture.module.css';

/** Says where the picture comes from, and lets the user choose their own. */
export function ProfilePicture({ user }: { user: CurrentUser }) {
  const updateUser = useAuthStore((state) => state.updateUser);
  const fileRef = useRef<HTMLInputElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [picture, setPicture] = useState<ImageBitmap | null>(null);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const removing = useMutation({
    mutationFn: profileApi.removePicture,
    onSuccess: (profile) => {
      updateUser(profile);
      toast.success(t`Picture removed`);
      // The button that had the focus is gone.
      actionsRef.current?.querySelector('button')?.focus();
    },
  });

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // The same file can be chosen again after a mistake.
    event.target.value = '';
    if (!file) return;
    removing.reset();
    setIsUnreadable(false);
    try {
      setPicture(await openPicture(file));
    } catch {
      setIsUnreadable(true);
    }
  }

  const hasPicture = user.avatar_media_id !== null;
  const failure = isUnreadable
    ? t`This file cannot be opened. Choose a JPEG, PNG or WebP picture.`
    : removing.isError
      ? pictureFailure(removing.error, 'removed')
      : undefined;
  return (
    <>
      <p className={formStyles.note}>
        {hasPicture
          ? t`Everyone who sees your profile sees this picture. Without it, you get a cube face made from your name.`
          : t`Your picture is a cube face made from your name. A new name turns it into a new face.`}
      </p>
      {(user.is_avatar_editable || hasPicture) && (
        <div ref={actionsRef} className={styles.actions}>
          {user.is_avatar_editable && (
            <Button kind="secondary" size="small" onClick={() => fileRef.current?.click()}>
              {hasPicture ? t`Change picture` : t`Use your own picture`}
            </Button>
          )}
          {hasPicture && (
            <Button
              kind="outline"
              size="small"
              loading={removing.isPending}
              loadingLabel={t`Removing`}
              onClick={() => removing.mutate()}
            >
              <Trans>Remove picture</Trans>
            </Button>
          )}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept={PICTURE_TYPES}
        aria-label={t`Picture`}
        tabIndex={-1}
        className="visually-hidden"
        onChange={(event) => void open(event)}
      />
      {failure && (
        <StatusMessage tone="error" className={styles.failure}>
          {failure}
        </StatusMessage>
      )}
      <CropDialog
        picture={picture}
        onClose={() => setPicture(null)}
        onSaved={(profile) => {
          updateUser(profile);
          toast.success(t`Picture saved`);
          setPicture(null);
        }}
      />
    </>
  );
}
