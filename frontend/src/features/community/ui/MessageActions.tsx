import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';

import { Button, Dialog, TextLink } from '@/shared/ui';

import { type ChatMessage, deleteMessage, deleteOwnMessage, reportMessage } from '../api/chatApi';
import { ReportDialog } from './ReportDialog';

/** What someone wants to do with a message. */
export interface MessageQuestion {
  kind: 'report' | 'deleteOwn' | 'delete';
  message: ChatMessage;
}

interface MessageActionsProps {
  question?: MessageQuestion;
  onClose: () => void;
}

/** Asks once more before a message is reported or deleted. */
export function MessageActions({ question, onClose }: MessageActionsProps) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: ({ kind, message }: MessageQuestion) =>
      (kind === 'delete' ? deleteMessage : deleteOwnMessage)(message.id),
    onSuccess: (_, { message }) => {
      queryClient.setQueriesData<InfiniteData<{ items: ChatMessage[] }>>(
        { queryKey: ['chat'] },
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.filter(({ id }) => id !== message.id),
            })),
          },
      );
      close();
    },
  });

  function close() {
    remove.reset();
    onClose();
  }

  const isReport = question?.kind === 'report';
  const name = question?.message.person.display_name ?? '';
  return (
    <>
      <ReportDialog
        title={t`Report a message of ${name}`}
        description={
          <>
            <Trans>
              Only administrators read this. They can delete a message that breaks the{' '}
              <TextLink to="/rules">community rules</TextLink>, and hide the profile of whoever
              wrote it.
            </Trans>
          </>
        }
        question={t`What is wrong with the message?`}
        thanks={t`An administrator will look at the message.`}
        send={(text) => (question ? reportMessage(question.message.id, text) : Promise.resolve())}
        open={isReport}
        onClose={onClose}
      />
      <Dialog
        open={question !== undefined && !isReport}
        onClose={close}
        title={
          question?.kind === 'delete' ? t`Delete the message of ${name}?` : t`Delete the message?`
        }
        description={t`Nobody can read it any more then. This cannot be undone.`}
        status={
          remove.isError
            ? {
                tone: 'error',
                message: t`The message was not deleted. Check your connection, then try again.`,
              }
            : undefined
        }
        actions={
          <>
            <Button
              kind="destructive"
              loading={remove.isPending}
              loadingLabel={t`Deleting`}
              onClick={() => question && remove.mutate(question)}
            >
              <Trans>Delete message</Trans>
            </Button>
            <Button kind="secondary" onClick={close}>
              <Trans>Keep it</Trans>
            </Button>
          </>
        }
      />
    </>
  );
}
