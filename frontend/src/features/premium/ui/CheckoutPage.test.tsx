import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { premiumAnswers, renderPremium, subscription } from '../test/fixtures';
import { CheckoutPage } from './CheckoutPage';

const PAY = 'POST /premium/checkout';
const STRIPE = 'https://checkout.stripe.com/c/1';

describe('CheckoutPage', () => {
  const assign = vi.fn<(url: string) => void>();

  beforeEach(() => {
    setAuthState('authenticated');
    assign.mockReset();
    vi.stubGlobal('location', { ...window.location, assign });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const open = (answers: Parameters<typeof renderPremium>[2], search = '') =>
    renderPremium(<CheckoutPage />, `/premium/checkout${search}`, answers);
  const payButton = () => screen.findByRole('button', { name: 'Go to payment' });

  it('leads to the payment for the chosen plan', async () => {
    const user = userEvent.setup();
    open({
      ...premiumAnswers(null),
      [PAY]: { status: 200, body: { url: STRIPE } },
    });

    expect(await screen.findByRole('radio', { name: /^Yearly/ })).toBeChecked();
    expect(screen.getByText('Two months less than paying monthly')).toBeInTheDocument();
    expect(screen.getByText('Today you pay')).toHaveTextContent('49.90 €');

    await user.click(screen.getByRole('radio', { name: /^Monthly/ }));
    expect(screen.getByText('Today you pay')).toHaveTextContent('4.99 €');
    await user.click(await payButton());

    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE));
    const sent = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'POST');
    expect(sent?.[1]?.body).toBe('{"plan":"MONTHLY"}');
    // The page is about to be left, so nobody can begin a second payment.
    expect(screen.getByRole('button', { name: 'Opening the payment' })).toBeInTheDocument();
  });

  it('can be used again when the browser shows it as it was left', async () => {
    const user = userEvent.setup();
    open({ ...premiumAnswers(null), [PAY]: { status: 200, body: { url: STRIPE } } });
    await user.click(await payButton());
    await vi.waitFor(() => expect(assign).toHaveBeenCalled());

    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });

    expect(await payButton()).toBeEnabled();
  });

  it('says that nothing was charged if the payment does not open', async () => {
    const user = userEvent.setup();
    const { answers } = open({ ...premiumAnswers(null), [PAY]: { status: 503 } });

    await user.click(await payButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nothing was charged. Try it again.',
    );

    answers[PAY] = { status: 409 };
    await user.click(await payButton());
    expect(await screen.findByText(/You already have Premium/)).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });

  it('offers no second subscription', async () => {
    open(premiumAnswers(subscription));

    expect(
      await screen.findByRole('heading', { name: 'You already have Premium' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Go to payment' })).not.toBeInTheDocument();
  });

  it('loads the prices again after a failure', async () => {
    const { answers } = open({ ...premiumAnswers(null), '/premium/plans': 'network-error' });
    await screen.findByRole('heading', { name: 'The prices did not load' });

    Object.assign(answers, premiumAnswers(null));
    await userEvent.click(screen.getByRole('button', { name: 'Load them again' }));

    expect(await payButton()).toBeInTheDocument();
  });

  it('waits after the payment until Premium has begun', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { answers } = open(premiumAnswers(null), '?paid=1');
    expect(
      await screen.findByRole('heading', { name: 'Your payment is being confirmed' }),
    ).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(31_000));
    expect(screen.getByText(/You do not have to pay again/)).toBeInTheDocument();

    Object.assign(answers, premiumAnswers(subscription));
    await act(() => vi.advanceTimersByTimeAsync(2_500));
    expect(await screen.findByRole('heading', { name: 'You have Premium' })).toBeInTheDocument();
  });
});
