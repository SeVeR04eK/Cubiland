import { useMutation, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { authApi } from '@/features/identity';
import { LinkButton, Skeleton, toast } from '@/shared/ui';

import { accountQuery } from '../api/accountApi';
import styles from './AccountPage.module.css';

/** What the user signs in with. */
export function AccountDetails({ username }: { username: string }) {
  const account = useQuery(accountQuery());
  const email = account.data?.email;

  const link = useMutation({
    mutationFn: authApi.requestPasswordReset,
    onSuccess: (_, address) =>
      toast.success('We have sent you a link', {
        description: `Open the email to ${address} to choose a new password.`,
      }),
    onError: () =>
      toast.error('The link could not be sent', {
        description: 'Your password has not changed. Try again in a moment.',
      }),
  });

  let address: ReactNode = email;
  if (account.isError && !email) address = 'It could not be loaded.';
  else if (!email) address = <Skeleton width={180} />;

  return (
    <section aria-labelledby="account">
      <h2 id="account" className={styles.heading}>
        Your account
      </h2>
      <dl className={styles.rows}>
        <Row
          name="Email"
          action={
            account.isError &&
            !email && <LinkButton onClick={() => void account.refetch()}>Load again</LinkButton>
          }
        >
          {address}
        </Row>
        <Row name="Username">{username}</Row>
        <Row
          name="Password"
          action={
            email && (
              <LinkButton
                aria-label="Change the password"
                aria-disabled={link.isPending}
                onClick={() => !link.isPending && link.mutate(email)}
              >
                Change
              </LinkButton>
            )
          }
        >
          You get a link by email to change it.
        </Row>
      </dl>
      <p role="status" className="visually-hidden">
        {link.isPending && 'Sending the link'}
      </p>
    </section>
  );
}

function Row({
  name,
  action,
  children,
}: {
  name: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.row}>
      <dt>{name}</dt>
      <dd>
        <span className={styles.value}>{children}</span>
        {action}
      </dd>
    </div>
  );
}
