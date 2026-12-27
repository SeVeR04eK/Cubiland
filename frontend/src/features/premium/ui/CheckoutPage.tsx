import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useId, useState } from 'react';
import { useSearchParams } from 'react-router';

import { ApiError } from '@/services/api';
import { cx } from '@/shared/lib/cx';
import { loadFailure } from '@/shared/lib/loadFailure';
import { useExternalPage } from '@/shared/lib/useExternalPage';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, Skeleton, StatusMessage } from '@/shared/ui';

import {
  type Plan,
  type PlanPrice,
  plansQuery,
  startCheckout,
  subscriptionQuery,
} from '../api/premiumApi';
import { formatPrice, savingOf } from '../lib/prices';
import { AfterPayment } from './AfterPayment';
import styles from './CheckoutPage.module.css';

/** Asks how often the user wants to pay, and leads to the payment service. */
export function CheckoutPage() {
  usePageTitle(t`Get Premium`);
  // The payment service leads back here, with this after a payment.
  const hasPaid = useSearchParams()[0].has('paid');
  const plans = useQuery(plansQuery());
  const subscription = useQuery(subscriptionQuery(hasPaid));
  const { hasFailed, isRetrying, retry } = loadFailure([plans, subscription]);

  if (hasPaid) return <AfterPayment />;
  if (subscription.data) {
    return (
      <MatPage
        title={t`You already have Premium`}
        text={t`On your account page you can see until when, and change or cancel it.`}
        actions={
          <ButtonLink to="/account">
            <Trans>Open your account</Trans>
          </ButtonLink>
        }
      />
    );
  }
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The prices did not load`}
        text={t`Nothing was charged. Check your connection, then load them again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load them again</Trans>
          </Button>
        }
      />
    );
  }

  return (
    <main className={styles.page}>
      <section data-ground="mat" className={styles.mat}>
        <h1 className={styles.title}>
          <Trans>Premium</Trans>
        </h1>
        <p className={styles.lead}>
          <Trans>
            Video lessons, advanced courses, all weekly challenges and trends over months.
          </Trans>
        </p>
      </section>
      <div data-ground="sheet" className={styles.sheet}>
        {plans.data && !subscription.isPending ? <PlanForm prices={plans.data} /> : <Loading />}
      </div>
    </main>
  );
}

function PlanForm({ prices }: { prices: PlanPrice[] }) {
  const group = useId();
  const [plan, setPlan] = useState<Plan>('YEARLY');
  const { open, isOpening, error } = useExternalPage(startCheckout);
  const priceOf = (wanted: Plan) => prices.find((price) => price.plan === wanted);
  const monthly = priceOf('MONTHLY');
  const yearly = priceOf('YEARLY');
  if (!monthly || !yearly) return null;

  const options = [
    { price: monthly, name: t`Monthly`, about: t`Every month` },
    { price: yearly, name: t`Yearly`, about: savingOf(monthly, yearly) ?? t`Once a year` },
  ];

  function pay(event: FormEvent) {
    event.preventDefault();
    if (!isOpening) open(plan);
  }

  return (
    <form onSubmit={pay}>
      <fieldset disabled={isOpening} className={styles.plans}>
        <legend className={styles.question}>
          <Trans>How do you want to pay?</Trans>
        </legend>
        {options.map(({ price, name, about }) => (
          <label key={price.plan} className={cx(styles.plan, price.plan === plan && styles.chosen)}>
            <input
              type="radio"
              name={group}
              checked={price.plan === plan}
              className={styles.radio}
              onChange={() => setPlan(price.plan)}
            />
            <span>
              <span className={styles.name}>{name}</span>
              <span className={styles.about}>{about}</span>
            </span>
            <span className={styles.price}>{formatPrice(price)}</span>
          </label>
        ))}
      </fieldset>
      <p className={styles.total}>
        <Trans>Today you pay</Trans>
        <strong>{formatPrice(plan === 'MONTHLY' ? monthly : yearly)}</strong>
      </p>
      {error && (
        <StatusMessage tone="error" className={styles.error}>
          {error instanceof ApiError && error.status === 409
            ? t`You already have Premium. Nothing was charged.`
            : t`The payment page could not be opened. Nothing was charged. Try it again.`}
        </StatusMessage>
      )}
      <div className={styles.actions}>
        <Button type="submit" loading={isOpening} loadingLabel={t`Opening the payment`}>
          <Trans>Go to payment</Trans>
        </Button>
        <ButtonLink to="/premium" kind="secondary">
          <Trans>Back</Trans>
        </ButtonLink>
      </div>
      <p className={styles.note}>
        <Trans>You pay on Stripe’s own page. Cubiland never sees your card number.</Trans>{' '}
        {plan === 'MONTHLY'
          ? t`It is paid again every month until you cancel, which you can do at any time on your account page.`
          : t`It is paid again every year until you cancel, which you can do at any time on your account page.`}
      </p>
    </form>
  );
}

function Loading() {
  return (
    <>
      <p role="status" className="visually-hidden">
        <Trans>Loading the prices</Trans>
      </p>
      <div aria-hidden="true" className={styles.plans}>
        <Skeleton width={280} height={34} />
        <Skeleton height={92} />
        <Skeleton height={92} />
      </div>
    </>
  );
}
