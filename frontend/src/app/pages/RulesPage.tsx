import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { env } from '@/shared/config/env';
import { TextLink } from '@/shared/ui';

import { TextPage, type TextSection } from './TextPage';

const SECTIONS: TextSection[] = [
  {
    question: t`Be kind`,
    answer: (
      <p>
        <Trans>No insults, threats or hate, neither in a name or picture nor in a text.</Trans>
      </p>
    ),
  },
  {
    question: t`Keep it fit for everyone`,
    answer: (
      <p>
        <Trans>
          Children use Cubiland, too. Show nothing sexual or violent, and nothing illegal.
        </Trans>
      </p>
    ),
  },
  {
    question: t`Be yourself`,
    answer: (
      <p>
        <Trans>
          A nickname is fine, but do not pretend to be someone else. Use only pictures that you may
          use.
        </Trans>
      </p>
    ),
  },
  {
    question: t`Keep private things private`,
    answer: (
      <p>
        <Trans>Do not publish an address, a phone number or a school, not even your own.</Trans>
      </p>
    ),
  },
  {
    question: t`Do not advertise`,
    answer: (
      <p>
        <Trans>
          Recommend a cube if you like it, but do not sell anything here. Do not write the same
          message again and again.
        </Trans>
      </p>
    ),
  },
  {
    question: t`Be honest about your times`,
    answer: (
      <p>
        <Trans>Others compare theirs with yours. Save only what you have solved yourself.</Trans>
      </p>
    ),
  },
  {
    question: t`What if someone breaks a rule?`,
    answer: (
      <p>
        <Trans>
          Report the profile, or the message in the chat. An administrator looks at it and can
          delete the message or hide the profile. The owner keeps the account with everything in it,
          but nobody sees the messages of a hidden profile. If yours was hidden and you think that
          this is wrong, write to{' '}
          <TextLink to={`mailto:${env.contactEmail}`}>{env.contactEmail}</TextLink>.
        </Trans>
      </p>
    ),
  },
];

/** What applies wherever users can see each other. */
export function RulesPage() {
  return (
    <TextPage
      title={t`Community rules`}
      lead={t`What applies wherever others can see you.`}
      sections={SECTIONS}
    />
  );
}
