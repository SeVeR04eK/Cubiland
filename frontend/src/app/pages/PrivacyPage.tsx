import type { ReactNode } from 'react';

import { env } from '@/shared/config/env';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { TextLink } from '@/shared/ui';

import styles from './PrivacyPage.module.css';

const SECTIONS: { question: string; answer: ReactNode }[] = [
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
          results, achievements, goals, coins, and your settings. This is what an account is for.
        </p>
        <p>
          For every device that is signed in, the name of its browser and system and when it was
          last used, so that you can recognise it.
        </p>
      </>
    ),
  },
  {
    question: 'Are there cookies?',
    answer: (
      <p>
        Two, and only after you sign in. One keeps you signed in, and the other protects your
        account from requests of other sites. If a solve cannot be saved, your browser keeps it
        until it is.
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

/** What happens with the data of the people who use Cubiland. */
export function PrivacyPage() {
  usePageTitle('Privacy');
  return (
    <main data-ground="sheet" className={styles.sheet}>
      <div className={styles.head}>
        <h1 className={styles.title}>Privacy</h1>
        <p className={styles.lead}>What Cubiland knows about you, and how to get rid of it.</p>
      </div>
      <dl className={styles.sections}>
        {SECTIONS.map(({ question, answer }) => (
          <div key={question}>
            <dt className={styles.question}>{question}</dt>
            <dd className={styles.answer}>{answer}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
