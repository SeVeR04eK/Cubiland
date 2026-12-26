import { useMutation } from '@tanstack/react-query';
import { type ChangeEvent, useRef } from 'react';

import { imageUrl } from '@/features/learning';
import { ApiError } from '@/services/api';
import { openPicture, PICTURE_TYPES, pictureFile } from '@/shared/lib/pictureFile';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, StatusMessage } from '@/shared/ui';

import { uploadPicture } from '../api/adminApi';
import { isPicture } from '../lib/lessonDraft';
import { UPLOADING } from '../model/useIsUploading';
import styles from './PictureUpload.module.css';

/** Twice the width of the text of a lesson, for sharp screens. */
const MAX_SIDE = 1600;

/** Makes the picture as small as it is shown: a phone takes far larger ones. */
async function upload(file: File): Promise<string> {
  const picture = await openPicture(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return uploadPicture(await pictureFile(canvas));
}

function uploadFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Choose a JPEG, PNG or WebP picture.';
  if (error.status === 503) return 'This server cannot store pictures at the moment.';
  if (error.status === 422) return 'This picture was not accepted. Choose another one.';
  return 'The picture was not uploaded. Check your connection, then try again.';
}

interface PictureUploadProps {
  src: string;
  disabled: boolean;
  onUploaded: (src: string) => void;
}

/** Uploads a picture for a lesson, and shows the one that is there. */
export function PictureUpload({ src, disabled, onUploaded }: PictureUploadProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const isMounted = useMounted();
  const uploading = useMutation({
    mutationKey: UPLOADING,
    mutationFn: upload,
    // Fails at once without a connection, instead of holding up the lesson.
    networkMode: 'always',
    onSuccess: (uploaded) => {
      // This part of the lesson may have been removed in the meantime.
      if (isMounted()) onUploaded(uploaded);
    },
  });

  function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // The same file can be chosen again after a mistake.
    event.target.value = '';
    if (file) uploading.mutate(file);
  }

  return (
    <div className={styles.upload}>
      {/* What it shows is written in the next field. */}
      {isPicture(src) && <img key={src} src={imageUrl(src)} alt="" className={styles.picture} />}
      <Button
        kind="secondary"
        size="small"
        disabled={disabled}
        loading={uploading.isPending}
        loadingLabel="Uploading"
        onClick={() => fileRef.current?.click()}
      >
        Upload a picture
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept={PICTURE_TYPES}
        aria-label="Picture file"
        tabIndex={-1}
        className="visually-hidden"
        onChange={open}
      />
      {uploading.isError && (
        <StatusMessage tone="error">{uploadFailure(uploading.error)}</StatusMessage>
      )}
    </div>
  );
}
