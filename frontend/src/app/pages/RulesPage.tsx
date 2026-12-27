import { env } from '@/shared/config/env';
import { TextLink } from '@/shared/ui';

import { TextPage, type TextSection } from './TextPage';

const SECTIONS: TextSection[] = [
  {
    question: 'Be kind',
    answer: <p>No insults, threats or hate, neither in a name or picture nor in a text.</p>,
  },
  {
    question: 'Keep it fit for everyone',
    answer: <p>Children use Cubiland, too. Show nothing sexual or violent, and nothing illegal.</p>,
  },
  {
    question: 'Be yourself',
    answer: (
      <p>
        A nickname is fine, but do not pretend to be someone else. Use only pictures that you may
        use.
      </p>
    ),
  },
  {
    question: 'Keep private things private',
    answer: <p>Do not publish an address, a phone number or a school, not even your own.</p>,
  },
  {
    question: 'Do not advertise',
    answer: (
      <p>
        Recommend a cube if you like it, but do not sell anything here. Do not write the same
        message again and again.
      </p>
    ),
  },
  {
    question: 'Be honest about your times',
    answer: <p>Others compare theirs with yours. Save only what you have solved yourself.</p>,
  },
  {
    question: 'What if someone breaks a rule?',
    answer: (
      <p>
        Report the profile, or the message in the chat. An administrator looks at it and can delete
        the message or hide the profile. The owner keeps the account with everything in it, but
        nobody sees the messages of a hidden profile. If yours was hidden and you think that this is
        wrong, write to <TextLink to={`mailto:${env.contactEmail}`}>{env.contactEmail}</TextLink>.
      </p>
    ),
  },
];

/** What applies wherever users can see each other. */
export function RulesPage() {
  return (
    <TextPage
      title="Community rules"
      lead="What applies wherever others can see you."
      sections={SECTIONS}
    />
  );
}
