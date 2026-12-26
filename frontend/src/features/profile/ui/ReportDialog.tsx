import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useId, useRef, useState } from 'react';

import { Button, Dialog, TextArea, TextLink, toast } from '@/shared/ui';

import { type PublicProfile, reportPerson } from '../api/peopleApi';
import styles from './PersonPage.module.css';

// As in the backend: community/domain/entities/report.py.
const MAX_LENGTH = 500;

interface ReportDialogProps {
  person: PublicProfile;
  open: boolean;
  onClose: () => void;
}

/** Tells the administrators what is wrong with a profile. */
export function ReportDialog({ person, open, onClose }: ReportDialogProps) {
  const formId = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const report = useMutation({
    mutationFn: () => reportPerson(person.username, text.trim()),
    onSuccess: () => {
      toast.success('Report sent', { description: 'An administrator will look at the profile.' });
      close();
    },
  });

  function close() {
    setText('');
    setError(undefined);
    report.reset();
    onClose();
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (report.isPending) return;
    if (!text.trim()) {
      setError('Say what is wrong.');
      textRef.current?.focus();
      return;
    }
    report.mutate();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={`Report ${person.display_name}`}
      description={
        <>
          Only administrators read this. They can hide a profile that breaks the{' '}
          <TextLink to="/rules">community rules</TextLink>.
        </>
      }
      status={
        report.isError
          ? {
              tone: 'error',
              message: 'The report was not sent. Check your connection, then try again.',
            }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={report.isPending} loadingLabel="Sending">
            Send report
          </Button>
          <Button kind="secondary" onClick={close}>
            Cancel
          </Button>
        </>
      }
    >
      <form id={formId} noValidate className={styles.reportForm} onSubmit={send}>
        <TextArea
          ref={textRef}
          label="What is wrong with the profile?"
          rows={4}
          maxLength={MAX_LENGTH}
          value={text}
          error={error}
          onChange={(event) => {
            setText(event.target.value);
            setError(undefined);
          }}
        />
      </form>
    </Dialog>
  );
}
