import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import {
  accountQuery,
  connectGoogle,
  disconnectGoogle,
  GoogleButton,
  googleIdentityQuery,
} from '@/features/identity';
import { ApiError } from '@/services/api';
import { Button, Dialog, LinkButton, toast } from '@/shared/ui';

import styles from './AccountPage.module.css';
import { AccountRow } from './AccountRow';
import { PasswordQuestion } from './PasswordQuestion';

interface GoogleAccountProps {
  /** The user has just chosen a Google account, which only waits for the password. */
  isChosen: boolean;
}

/** The Google account that opens this account, too. */
export function GoogleAccount({ isChosen }: GoogleAccountProps) {
  const queryClient = useQueryClient();
  const account = useQuery(accountQuery()).data;
  const [question, setQuestion] = useState<'connect' | 'disconnect' | null>(
    isChosen ? 'connect' : null,
  );
  if (!account) return null;

  const update = () => queryClient.invalidateQueries({ queryKey: accountQuery().queryKey });
  const close = () => setQuestion(null);
  const address = account.google_email;

  return (
    <>
      <AccountRow
        name="Google"
        action={
          address === null ? (
            <LinkButton aria-label={t`Connect Google`} onClick={() => setQuestion('connect')}>
              <Trans>Connect</Trans>
            </LinkButton>
          ) : (
            account.has_password && (
              <LinkButton
                aria-label={t`Disconnect Google`}
                onClick={() => setQuestion('disconnect')}
              >
                <Trans>Disconnect</Trans>
              </LinkButton>
            )
          )
        }
      >
        {address ?? t`Not connected`}
        {address !== null && !account.has_password && (
          <span className={styles.detail}>
            <Trans>It is your only way in. With a password you could disconnect it.</Trans>
          </span>
        )}
      </AccountRow>
      {question === 'connect' && <ConnectQuestion onConnect={update} onClose={close} />}
      {question === 'disconnect' && (
        <PasswordQuestion
          title={t`Disconnect Google?`}
          description={t`${address ?? ''} can no longer open your account. You sign in with your password.`}
          submitLabel={t`Disconnect`}
          loadingLabel={t`Disconnecting`}
          submit={async (password) => {
            await disconnectGoogle(password);
            await update();
            toast.success(t`Google is disconnected`);
          }}
          onClose={close}
        />
      )}
    </>
  );
}

interface ConnectQuestionProps {
  onConnect: () => Promise<void>;
  onClose: () => void;
}

/** First the Google account has to be chosen at Google, then the password entered here. */
function ConnectQuestion({ onConnect, onClose }: ConnectQuestionProps) {
  const chosen = useQuery(googleIdentityQuery());
  // Which of the two questions it is comes with the answer.
  if (chosen.isPending) return null;

  if (!chosen.data) {
    return (
      <Dialog
        open
        onClose={onClose}
        title={t`Connect Google`}
        description={t`Choose the Google account with which you want to sign in. Your password goes on working.`}
        actions={
          <>
            <GoogleButton fullWidth purpose="CONNECT" returnTo="/account" />
            <Button kind="secondary" fullWidth onClick={onClose}>
              <Trans>Cancel</Trans>
            </Button>
          </>
        }
      />
    );
  }
  return (
    <PasswordQuestion
      title={t`Connect Google`}
      description={t`${chosen.data.email} will open your account from now on. Your password goes on working.`}
      submitLabel={t`Connect`}
      loadingLabel={t`Connecting`}
      submit={async (password) => {
        await connectGoogle(password);
        await onConnect();
        toast.success(t`Google is connected`);
      }}
      explain={(error) => {
        if (!(error instanceof ApiError)) return undefined;
        if (error.status === 409) return t`This Google account already opens another account.`;
        if (error.status === 410) return t`This took too long. Choose the Google account again.`;
        return undefined;
      }}
      onClose={onClose}
    />
  );
}
