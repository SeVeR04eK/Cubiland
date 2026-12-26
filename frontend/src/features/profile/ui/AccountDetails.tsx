import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { formatLongDay } from '@/shared/lib/formatDate';
import { LinkButton, Skeleton, TextLink } from '@/shared/ui';

import { accountQuery } from '../api/accountApi';
import styles from './AccountPage.module.css';

/** What the user signs in with. */
export function AccountDetails({ username }: { username: string }) {
  const account = useQuery(accountQuery());
  const email = account.data?.email;

  let address: ReactNode = email;
  let password: ReactNode = <Skeleton width={220} />;
  if (account.data) {
    const changedAt = account.data.password_changed_at;
    password = changedAt
      ? `Last changed on ${formatLongDay(changedAt)}`
      : 'Not changed since you signed up';
  } else if (account.isError) {
    address = 'It could not be loaded.';
    password = '';
  } else {
    address = <Skeleton width={180} />;
  }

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
            <TextLink to="/account/password" aria-label="Change the password">
              Change
            </TextLink>
          }
        >
          {password}
        </Row>
      </dl>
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
