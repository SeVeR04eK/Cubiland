import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Navigate, useParams } from 'react-router';

import { BigTime } from '@/features/solving';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { ButtonLink, Cube, Logo, TextLink } from '@/shared/ui';

import { ANSWERS } from '../lib/startingPoints';
import styles from './FirstStepPage.module.css';

/** The first thing to do for someone who is as fast as they have said. */
export function FirstStepPage() {
  const { answer } = useParams();
  const step = ANSWERS.find(({ slug }) => slug === answer)?.step;
  usePageTitle(step?.title ?? t`Welcome`);
  if (!step) return <Navigate to="/welcome" replace />;

  const { title, text, link, cube, timer } = step;
  return (
    <main data-ground="mat" className={styles.page}>
      <div className={styles.first}>
        <Logo className={styles.logo} />
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{text}</p>
        <ButtonLink to={link.to} state={link.state} className={styles.action}>
          {link.label}
        </ButtonLink>
        <div className={styles.picture}>
          <Cube {...cube} className={styles.cube} />
        </div>
      </div>
      <section aria-labelledby="with-the-timer" className={styles.timer}>
        <h2 id="with-the-timer" className={styles.timerTitle}>
          {timer.title}
        </h2>
        <p className={styles.lead}>{timer.text}</p>
        <div aria-hidden="true" className={styles.clock}>
          <BigTime text="0.00" />
        </div>
        <ButtonLink to="/timer" kind="outline" className={styles.action}>
          <Trans>Open the timer</Trans>
        </ButtonLink>
      </section>
      <TextLink to="/" replace className={styles.overview}>
        <Trans>Go to the overview</Trans>
      </TextLink>
    </main>
  );
}
