import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { openPortal, type Subscription, subscriptionQuery } from '@/features/premium';
import { formatLongDay } from '@/shared/lib/formatDate';
import { useExternalPage } from '@/shared/lib/useExternalPage';
import { LinkButton, Skeleton, TextLink, toast } from '@/shared/ui';

import styles from './AccountPage.module.css';
import { AccountRow } from './AccountRow';

/** What the user pays for, and the way to the page where that can be changed. */
export function Plan() {
  const { data: subscription, isPending, isError, refetch } = useQuery(subscriptionQuery());

  if (isPending) {
    return (
      <AccountRow name={t`Plan`}>
        <Skeleton width={160} />
      </AccountRow>
    );
  }
  if (isError && !subscription) {
    return (
      <AccountRow
        name={t`Plan`}
        action={
          <LinkButton onClick={() => void refetch()}>
            <Trans>Load again</Trans>
          </LinkButton>
        }
      >
        <Trans>It could not be loaded.</Trans>
      </AccountRow>
    );
  }
  if (!subscription) {
    return (
      <AccountRow
        name={t`Plan`}
        action={
          <TextLink to="/premium">
            <Trans>See Premium</Trans>
          </TextLink>
        }
      >
        <Trans>Free</Trans>
      </AccountRow>
    );
  }
  return (
    <AccountRow name={t`Plan`} action={<Manage />}>
      <Trans>Premium</Trans>
      <span className={styles.detail}>{describe(subscription)}</span>
    </AccountRow>
  );
}

function describe({ plan, period_ends_at, is_cancelled, is_past_due }: Subscription): string {
  const day = formatLongDay(period_ends_at);
  if (is_cancelled) return t`Cancelled. You have it until ${day}.`;
  if (is_past_due) return t`The last payment failed. Check how you pay, or Premium ends.`;
  return plan === 'YEARLY'
    ? t`Paid every year, next on ${day}.`
    : t`Paid every month, next on ${day}.`;
}

function Manage() {
  const { open, isOpening, error } = useExternalPage(openPortal);
  useEffect(() => {
    if (error) toast.error(t`Your plan could not be opened. Try it again later.`);
  }, [error]);
  return (
    <LinkButton
      disabled={isOpening}
      aria-label={isOpening ? undefined : t`Manage your plan`}
      onClick={() => open()}
    >
      {isOpening ? t`Opening` : t`Manage`}
    </LinkButton>
  );
}
