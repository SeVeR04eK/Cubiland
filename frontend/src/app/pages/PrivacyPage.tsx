import { useFeature } from '@/services/features';
import { env } from '@/shared/config/env';
import { TextLink } from '@/shared/ui';

import { TextPage, type TextSection } from './TextPage';

const SECTIONS: TextSection[] = [
  {
    question: 'Who runs Cubiland?',
    answer: (
      <p>
        {env.operatorName}. Write to{' '}
        <TextLink to={`mailto:${env.contactEmail}`}>{env.contactEmail}</TextLink> with any question
        about your data.
      </p>
    ),
  },
  {
    question: 'What is stored without an account?',
    answer: (
      <p>
        No times and no progress. What you solve is only in the open page and is gone when you
        reload it.
      </p>
    ),
  },
  {
    question: 'What is stored with an account?',
    answer: (
      <>
        <p>
          Your email address, your username, and what you add to your profile. Of a picture, only
          what it shows is kept, not where or with what it was taken. Your password is stored only
          as a hash, from which nobody can read it.
        </p>
        <p>
          What you do here: finished lessons, solves with their scrambles and your notes, practice
          results, achievements, goals, challenges, competitions, coins, and your settings. This is
          what an account is for.
        </p>
        <p>
          For every device that is signed in, the name of its browser and system and when it was
          last used, so that you can recognise it.
        </p>
        <p>
          If you turn on lesson reminders, the days, the time and your time zone. They are gone when
          you turn the reminders off.
        </p>
      </>
    ),
  },
  {
    question: 'What do others see of me?',
    answer: (
      <p>
        Nothing, unless you make your profile public on your account page or have friends here. If
        it is public, everyone sees your picture, names, bio, best times, stars and patterns, your
        place on the leaderboards and your results in competitions, but neither your email address
        nor your other solves. If it is private, those whom you add as friends see the same without
        your places and results. Whoever has the link with which you invite friends sees your
        picture and names. If you report someone, only administrators learn who it was.
      </p>
    ),
  },
  {
    question: 'Are there cookies?',
    answer: (
      <p>
        Two that stay, and only after you sign in. One keeps you signed in, and the other protects
        your account from requests of other sites. If a solve cannot be saved, your browser keeps it
        until it is. It also remembers your theme, the settings and the session of your timer, and
        what you use from the shop.
      </p>
    ),
  },
  {
    question: 'Are visitors counted?',
    answer: (
      <p>
        Yes, but not followed. Cubiland counts how many people come each day, which pages they open,
        and which sites led them here. For this, your IP address and the name of your browser become
        a number that is of no use on the next day. If your browser asks not to be tracked, nothing
        is counted.
      </p>
    ),
  },
  {
    question: 'Who else gets data?',
    answer: (
      <>
        <p>
          The company whose server Cubiland runs on, and Resend, which delivers the emails and so
          gets your email address. Other companies store the profile pictures, and the backups,
          which are encrypted first.
        </p>
        <p>
          When you choose a password, Cubiland asks Have I Been Pwned whether it is known from a
          data leak. It sends five characters of a hash, never the password. Reports about errors go
          to Sentry without your name, address or input. Nobody gets data for advertising.
        </p>
      </>
    ),
  },
  {
    question: 'How long is it kept?',
    answer: (
      <p>
        Until you delete your account, which works at once. Your picture follows within about a day.
        Backups that still contain your data are gone after four weeks. Sent emails are deleted
        after a week, and a device that is not used for 30 days is signed out. The log of the server
        holds IP addresses and requested pages, and is overwritten when it is full.
      </p>
    ),
  },
  {
    question: 'What can I do?',
    answer: (
      <p>
        On your <TextLink to="/account">account page</TextLink> you can correct your data, download
        all of it, and delete the account. You can also complain to the data protection authority of
        your country.
      </p>
    ),
  },
];

const CHAT: TextSection = {
  question: 'What happens with my messages in the chat?',
  answer: (
    <p>
      Every user can read them. You can delete them, and all of them are deleted after 90 days. If
      someone reports a message, the report keeps a copy until an administrator has dealt with it.
    </p>
  ),
};

const PREMIUM: TextSection = {
  question: 'What happens when I pay for Premium?',
  answer: (
    <p>
      You pay on a page of Stripe, which gets your email address and how you pay from you. Cubiland
      never sees that. It stores only the number of your customer account at Stripe, your plan, and
      until when it is paid. If you delete your account, the one at Stripe is deleted too. Stripe
      has to keep some records of payments for longer, because the law asks for it.
    </p>
  ),
};

const BLUETOOTH: TextSection = {
  question: 'What happens when I connect a timer or a cube?',
  answer: (
    <p>
      Your browser talks to it directly. Cubiland gets only the solve, as with any other timer, and
      from a cube also the turns that you made. If you type the address of a cube, it stays in your
      browser.
    </p>
  ),
};

const GOOGLE: TextSection = {
  question: 'What happens when I sign in with Google?',
  answer: (
    <p>
      Google learns that you use Cubiland. It tells Cubiland your email address and a number that
      stands for your Google account, and nothing else: not your name, not your picture, not your
      contacts. Both are stored with your account until you disconnect Google or delete the account.
      On the way, two more cookies keep your place for at most ten minutes.
    </p>
  ),
};

/** What happens with the data of the people who use Cubiland. */
export function PrivacyPage() {
  const hasChat = useFeature('chat');
  const hasPremium = useFeature('premium');
  const hasGoogle = useFeature('google_sign_in');
  const hasBluetooth = useFeature('bluetooth');
  const sections = SECTIONS.flatMap((section) => {
    if (hasChat && section.question === 'What do others see of me?') return [section, CHAT];
    if (hasBluetooth && section.question === 'Are there cookies?') return [section, BLUETOOTH];
    if (section.question !== 'Who else gets data?') return [section];
    return [section, hasGoogle && GOOGLE, hasPremium && PREMIUM].filter((part) => part !== false);
  });
  return (
    <TextPage
      title="Privacy"
      lead="What Cubiland knows about you, and how to get rid of it."
      sections={sections}
    />
  );
}
