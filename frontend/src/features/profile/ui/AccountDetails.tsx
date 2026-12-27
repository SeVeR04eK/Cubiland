import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { accountQuery } from '@/features/identity';
import { useFeature } from '@/services/features';
import { formatLongDay } from '@/shared/lib/formatDate';
import { LinkButton, Skeleton, TextLink } from '@/shared/ui';

import styles from './AccountPage.module.css';
import { AccountRow as Row } from './AccountRow';
import { GoogleAccount } from './GoogleAccount';
import { Plan } from './Plan';

interface AccountDetailsProps {
  username: string;
  /** The user has just come back from choosing a Google account to connect. */
  isGoogleChosen: boolean;
}

/** What the user signs in with. */
export function AccountDetails({ username, isGoogleChosen }: AccountDetailsProps) {
  const account = useQuery(accountQuery());
  const hasPremium = useFeature('premium');
  const hasGoogle = useFeature('google_sign_in');
  const hasPassword = account.data?.has_password ?? true;
  const email = account.data?.email;

  const pending = account.data?.pending_email;
  let address: ReactNode = email;
  if (pending) {
    address = (
      <>
        {email}
        <span className={styles.detail}>
          Open the link that we sent to {pending} to use that address.
        </span>
      </>
    );
  }
  let password: ReactNode = <Skeleton width={220} />;
  if (account.data) {
    const changedAt = account.data.password_changed_at;
    if (!hasPassword) password = 'None, because you sign in with Google';
    else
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
            account.isError && !email ? (
              <LinkButton onClick={() => void account.refetch()}>Load again</LinkButton>
            ) : (
              <TextLink to="/account/email" aria-label="Change the email">
                Change
              </TextLink>
            )
          }
        >
          {address}
        </Row>
        <Row name="Username">{username}</Row>
        <Row
          name="Password"
          action={
            <TextLink
              to="/account/password"
              aria-label={hasPassword ? 'Change the password' : 'Choose a password'}
            >
              {hasPassword ? 'Change' : 'Choose'}
            </TextLink>
          }
        >
          {password}
        </Row>
        {hasGoogle && <GoogleAccount isChosen={isGoogleChosen} />}
        {hasPremium && <Plan />}
      </dl>
    </section>
  );
}
