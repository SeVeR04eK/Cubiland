import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { ButtonLink, MatPage } from '@/shared/ui';

import { subscriptionQuery } from '../api/premiumApi';

const ASK_EVERY_MS = 2_000;
const USUAL_MS = 30_000;

/**
 * Waits for Premium to begin. The payment service tells the server about the
 * payment, which can take longer than the way back to this page.
 */
export function AfterPayment() {
  const { data: subscription } = useQuery({
    ...subscriptionQuery(true),
    staleTime: 0,
    refetchInterval: ({ state }) => (state.data ? false : ASK_EVERY_MS),
  });
  const [takesLong, setTakesLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTakesLong(true), USUAL_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <p role="status" className="visually-hidden">
        {subscription ? t`You have Premium` : t`Waiting for the payment`}
      </p>
      {subscription ? (
        <MatPage
          title={t`You have Premium`}
          text={t`Thank you. All videos, courses and weekly challenges and the trends over months are open now.`}
          actions={
            <>
              <ButtonLink to="/community/challenges">
                <Trans>See the challenges</Trans>
              </ButtonLink>
              <ButtonLink to="/statistics" kind="secondary">
                <Trans>Open statistics</Trans>
              </ButtonLink>
            </>
          }
        />
      ) : (
        <MatPage
          title={t`Your payment is being confirmed`}
          text={
            takesLong
              ? t`It takes longer than usual. You do not have to pay again: Premium begins as soon as the payment has arrived, and your account page shows it.`
              : t`This takes a few seconds. You can stay on this page.`
          }
          actions={
            takesLong && (
              <ButtonLink to="/account" kind="secondary">
                <Trans>Open your account</Trans>
              </ButtonLink>
            )
          }
        />
      )}
    </>
  );
}
