import { type FormEvent, useId, useRef, useState } from 'react';

import type { SkillLevel } from '@/features/learning';
import { useFeature } from '@/services/features';
import { Button, Checkbox, Choice, Dialog, TextArea, TextField } from '@/shared/ui';

import type { CourseDetails } from '../api/types';
import { MAX_TITLE_LENGTH } from '../lib/lessonDraft';
import { changeFailure } from '../model/useContentChange';
import styles from './FormDialog.module.css';

const LEVELS: { value: SkillLevel; label: string }[] = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
];
const NEW: CourseDetails = {
  title: '',
  description: '',
  puzzle: '3×3×3',
  skill_level: 'BEGINNER',
  needs_premium: false,
};
// As in the backend: domain/entities/course.py.
const LIMITS = { title: MAX_TITLE_LENGTH, description: 1000, puzzle: 20 };
const MISSING = {
  title: 'Enter a title.',
  description: 'Say what the course teaches.',
  puzzle: 'Enter a puzzle.',
};

type TextName = keyof typeof LIMITS;

export interface ContentDialogProps<Details> {
  open: boolean;
  title: string;
  submitLabel: string;
  /** What is changed. Without it, something new is written. */
  initial?: Details;
  change: { isPending: boolean; error: unknown; reset: () => void };
  onSubmit: (details: Details) => void;
  onClose: () => void;
}

/** What learners read about a course before they open it. */
export function CourseDialog({
  open,
  title,
  submitLabel,
  initial = NEW,
  change,
  onSubmit,
  onClose,
}: ContentDialogProps<CourseDetails>) {
  const formId = useId();
  const hasPremium = useFeature('premium');
  const formRef = useRef<HTMLFormElement>(null);
  /** Only what has been changed. */
  const [typed, setTyped] = useState<Partial<CourseDetails>>({});
  const [errors, setErrors] = useState<Partial<Record<TextName, string>>>({});
  const values = { ...initial, ...typed };

  // Whatever was typed the last time, it begins with what is stored now.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTyped({});
      setErrors({});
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
    const wrong: typeof errors = {};
    for (const name of ['title', 'description', 'puzzle'] as const) {
      if (values[name].trim() === '') wrong[name] = MISSING[name];
    }
    setErrors(wrong);
    const first = Object.keys(wrong)[0];
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    else onSubmit(values);
  }

  const field = (name: TextName) => ({
    name,
    value: values[name],
    maxLength: LIMITS[name],
    error: errors[name],
    readOnly: change.isPending,
    onChange: (event: { target: { value: string } }) => {
      setTyped({ ...typed, [name]: event.target.value });
      setErrors({ ...errors, [name]: undefined });
    },
  });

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
      <form ref={formRef} id={formId} noValidate className={styles.form} onSubmit={submit}>
        <TextField label="Title" data-autofocus autoComplete="off" {...field('title')} />
        <TextArea label="Description" rows={3} {...field('description')} />
        <TextField label="Puzzle" autoComplete="off" {...field('puzzle')} />
        <div className={styles.choice}>
          <span aria-hidden="true" className={styles.label}>
            Level
          </span>
          <Choice
            label="Level"
            options={LEVELS}
            value={values.skill_level}
            disabled={change.isPending}
            className={styles.options}
            onChange={(skill_level) => setTyped({ ...typed, skill_level })}
          />
        </div>
        {hasPremium && (
          <Checkbox
            checked={values.needs_premium}
            disabled={change.isPending}
            onChange={(needs_premium) => setTyped({ ...typed, needs_premium })}
          >
            Lessons need Premium
          </Checkbox>
        )}
      </form>
    </Dialog>
  );
}
