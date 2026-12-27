# ADR-0016: Payments on the Pages of Stripe

- **Status:** Accepted
- **Date:** 2026-12-26
- **Scope:** Premium

## Context

Premium is paid every month or every year. Users have to be able to pay, to change how they pay, to get receipts and to cancel. The API has to know at any moment who has Premium, also when Stripe cannot be reached.

## Decision

Users pay on **Stripe Checkout** and manage their subscription in the **customer portal of Stripe**. Both are pages of Stripe, to which Cubiland only leads.

The API keeps a **copy of the subscription** of each user. A message of Stripe says whose subscription has changed, and the API then reads its present state from Stripe. Nothing is taken from the message itself. The copy is also read anew when it says that the paid time is over.

Stripe gets the choice of the plan from Cubiland, and nothing about the user. It asks for the email address for the receipts itself.

## Alternatives Considered

- **Stripe Elements in our own page:** not selected, because it needs scripts of Stripe on the site and pages of our own for changed cards, failed payments and receipts.
- **Taking the state from the messages:** not selected, because they can arrive twice or in the wrong order.
- **Asking Stripe for every request:** not selected, because the statistics and the challenges would be slow, and closed while Stripe does not answer.
- **A company that sells in our name, such as Paddle:** it would take care of the taxes in every country. It stays possible, because only `StripePayments` knows Stripe.

## Consequences

**Benefits**

- No number of a card reaches Cubiland, and no script of Stripe its pages.
- A lost or repeated message does no harm.
- The state can be repaired at any time by reading it again.

**Trade-offs**

- The pages for paying do not look like Cubiland.
- After a payment, the user waits some seconds until the message has arrived.
- Taxes, refunds and the terms are the task of whoever runs Cubiland.
- Someone who has opened the page for paying can delete the account only while Stripe answers.

## Related Documents

- `../API_DESIGN.md`
- `../BACKEND_ARCHITECTURE.md`
- `../DOMAIN_AND_DATABASE.md`
- `../../02-requirements/BUSINESS_RULES.md`
- `../../06-deployment/DEPLOYMENT.md`
