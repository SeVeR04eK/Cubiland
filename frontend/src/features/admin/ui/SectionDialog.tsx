import { type FormEvent, useId, useRef, useState } from 'react';

import { Button, Dialog, TextArea, TextField } from '@/shared/ui';

import type { SectionDetails } from '../api/types';
import { MAX_TITLE_LENGTH } from '../lib/lessonDraft';
import { changeFailure } from '../model/useContentChange';
import type { ContentDialogProps } from './CourseDialog';
import styles from './FormDialog.module.css';

// As in the backend: domain/entities/course.py.
const MAX_DESCRIPTION_LENGTH = 1000;

/** The heading of a group of lessons. */
export function SectionDialog({
  open,
  title,
  submitLabel,
  initial,
  change,
  onSubmit,
  onClose,
}: ContentDialogProps<SectionDetails>) {
  const formId = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  /** Only what has been changed. */
  const [typed, setTyped] = useState<{ title?: string; description?: string }>({});
  const [error, setError] = useState<string>();
  const values = {
    title: typed.title ?? initial?.title ?? '',
    description: typed.description ?? initial?.description ?? '',
  };

  // Whatever was typed the last time, it begins with what is stored now.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTyped({});
      setError(undefined);
    }
  }

  function close() {
    // A request cannot be taken back once it is sent.
    if (change.isPending) return;
    change.reset();
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (change.isPending) return;
    if (values.title.trim() === '') {
      setError('Enter a title.');
      titleRef.current?.focus();
      return;
    }
    onSubmit({ title: values.title, description: values.description.trim() || null });
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      status={
        change.error
          ? { tone: 'error', message: `${changeFailure(change.error).title}.` }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={change.isPending} loadingLabel="Saving">
            {submitLabel}
          </Button>
          <Button kind="secondary" disabled={change.isPending} onClick={close}>
            Cancel
          </Button>
        </>
      }
      className={styles.dialog}
    >
      <form id={formId} noValidate className={styles.form} onSubmit={submit}>
        <TextField
          ref={titleRef}
          label="Title"
          name="title"
          data-autofocus
          autoComplete="off"
          maxLength={MAX_TITLE_LENGTH}
          value={values.title}
          error={error}
          readOnly={change.isPending}
          onChange={(event) => {
            setTyped({ ...typed, title: event.target.value });
            setError(undefined);
          }}
        />
        <TextArea
          label="Description"
          name="description"
          hint="Can stay empty."
          rows={3}
          maxLength={MAX_DESCRIPTION_LENGTH}
          value={values.description}
          readOnly={change.isPending}
          onChange={(event) => setTyped({ ...typed, description: event.target.value })}
        />
      </form>
    </Dialog>
  );
}
