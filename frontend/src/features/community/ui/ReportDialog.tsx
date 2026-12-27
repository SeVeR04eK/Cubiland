import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react';

import { Button, Dialog, TextArea, toast } from '@/shared/ui';

import styles from './ReportDialog.module.css';

// As in the backend: community/domain/entities/report.py.
const MAX_LENGTH = 500;

interface ReportDialogProps {
  title: string;
  /** Who reads the report, and what can happen then. */
  description: ReactNode;
  question: string;
  /** What an administrator will do, once it is sent. */
  thanks: string;
  send: (text: string) => Promise<void>;
  open: boolean;
  onClose: () => void;
}

/** Tells the administrators what is wrong with something that others have written. */
export function ReportDialog({
  title,
  description,
  question,
  thanks,
  send,
  open,
  onClose,
}: ReportDialogProps) {
  const formId = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const report = useMutation({
    mutationFn: () => send(text.trim()),
    onSuccess: () => {
      toast.success(t`Report sent`, { description: thanks });
      close();
    },
  });

  function close() {
    setText('');
    setError(undefined);
    report.reset();
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (report.isPending) return;
    if (!text.trim()) {
      setError(t`Say what is wrong.`);
      textRef.current?.focus();
      return;
    }
    report.mutate();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      description={description}
      status={
        report.isError
          ? {
              tone: 'error',
              message: t`The report was not sent. Check your connection, then try again.`,
            }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={report.isPending} loadingLabel={t`Sending`}>
            <Trans>Send report</Trans>
          </Button>
          <Button kind="secondary" onClick={close}>
            <Trans>Cancel</Trans>
          </Button>
        </>
      }
    >
      <form id={formId} noValidate className={styles.form} onSubmit={submit}>
        <TextArea
          ref={textRef}
          label={question}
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
