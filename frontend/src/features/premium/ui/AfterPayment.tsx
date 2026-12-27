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
        {subscription ? 'You have Premium' : 'Waiting for the payment'}
      </p>
      {subscription ? (
        <MatPage
          title="You have Premium"
          text="Thank you. All videos, courses and weekly challenges and the trends over months are open now."
          actions={
            <>
              <ButtonLink to="/community/challenges">See the challenges</ButtonLink>
              <ButtonLink to="/statistics" kind="secondary">
                Open statistics
              </ButtonLink>
            </>
          }
        />
      ) : (
        <MatPage
          title="Your payment is being confirmed"
          text={
            takesLong
              ? 'It takes longer than usual. You do not have to pay again: Premium begins as soon as the payment has arrived, and your account page shows it.'
              : 'This takes a few seconds. You can stay on this page.'
          }
          actions={
            takesLong && (
              <ButtonLink to="/account" kind="secondary">
                Open your account
              </ButtonLink>
            )
          }
        />
      )}
    </>
  );
}
