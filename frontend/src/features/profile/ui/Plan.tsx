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
      <AccountRow name="Plan">
        <Skeleton width={160} />
      </AccountRow>
    );
  }
  if (isError && !subscription) {
    return (
      <AccountRow
        name="Plan"
        action={<LinkButton onClick={() => void refetch()}>Load again</LinkButton>}
      >
        It could not be loaded.
      </AccountRow>
    );
  }
  if (!subscription) {
    return (
      <AccountRow name="Plan" action={<TextLink to="/premium">See Premium</TextLink>}>
        Free
      </AccountRow>
    );
  }
  return (
    <AccountRow name="Plan" action={<Manage />}>
      Premium
      <span className={styles.detail}>{describe(subscription)}</span>
    </AccountRow>
  );
}

function describe({ plan, period_ends_at, is_cancelled, is_past_due }: Subscription): string {
  const day = formatLongDay(period_ends_at);
  if (is_cancelled) return `Cancelled. You have it until ${day}.`;
  if (is_past_due) return 'The last payment failed. Check how you pay, or Premium ends.';
  return `Paid every ${plan === 'YEARLY' ? 'year' : 'month'}, next on ${day}.`;
}

function Manage() {
  const { open, isOpening, error } = useExternalPage(openPortal);
  useEffect(() => {
    if (error) toast.error('Your plan could not be opened. Try it again later.');
  }, [error]);
  return (
    <LinkButton
      disabled={isOpening}
      aria-label={isOpening ? undefined : 'Manage your plan'}
      onClick={() => open()}
    >
      {isOpening ? 'Opening' : 'Manage'}
    </LinkButton>
  );
}
