import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { timerSettingsQuery, useUpdateSettings } from '@/features/settings';
import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { useMounted } from '@/shared/lib/useMounted';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, Cube, LinkButton, Logo } from '@/shared/ui';

import { type Answer, answerPath, ANSWERS } from '../lib/startingPoints';
import { useAsked } from '../model/asked';
import styles from './StartingPointPage.module.css';

const SCRAMBLED = cubeStateFromMoves("R2 U' F2 L D2 B' R U2 F' L2 D R'");

/** Asks a new user how fast they are, which decides what they see first. */
export function StartingPointPage() {
  usePageTitle(t`How fast do you solve a cube?`);
  const navigate = useNavigate();
  const isMounted = useMounted();
  const group = useId();
  const user = useAuthStore((state) => state.user);
  const saved = useQuery(timerSettingsQuery()).data?.starting_point;
  const [chosen, choose] = useState<Answer>();
  const [hasFailed, setHasFailed] = useState(false);
  const update = useUpdateSettings();
  const answer = chosen ?? ANSWERS.find(({ value }) => value === saved) ?? ANSWERS[0];

  const userId = user?.id ?? null;
  useEffect(() => useAsked.setState({ userId }), [userId]);

  async function goOn(event: FormEvent) {
    event.preventDefault();
    setHasFailed(false);
    try {
      await update.mutateAsync({ starting_point: answer.value });
    } catch {
      if (isMounted()) setHasFailed(true);
      return;
    }
    if (isMounted()) await navigate(answerPath(answer), { replace: true });
  }

  function skip() {
    // If this is not saved, the question comes again another day.
    update.mutate({ starting_point: 'SKIPPED' });
    void navigate('/', { replace: true });
  }

  return (
    <main data-ground="mat" className={styles.page}>
      <header className={styles.head}>
        <Logo />
        <LinkButton onClick={skip} className={styles.skip}>
          <Trans>Skip</Trans>
        </LinkButton>
      </header>
      <h1 className={styles.title}>
        <Trans>How fast do you solve a cube?</Trans>
      </h1>
      <p className={styles.lead}>
        <Trans>
          <span className={styles.largeOnly}>Welcome, {user?.display_name}. </span>
          Your answer picks what we show you first.
        </Trans>
      </p>
      <form onSubmit={(event) => void goOn(event)}>
        <fieldset disabled={update.isPending} className={styles.answers}>
          <legend className="visually-hidden">
            <Trans>How fast do you solve a cube?</Trans>
          </legend>
          {ANSWERS.map((item) => (
            <label
              key={item.value}
              data-ground={item === answer ? 'sheet' : 'mat'}
              className={cx(styles.answer, item === answer && styles.chosen)}
            >
              <input
                type="radio"
                name={group}
                checked={item === answer}
                className="visually-hidden"
                onChange={() => choose(item)}
              />
              <span aria-hidden="true" className={styles.picture}>
                {item.time ?? <Cube state={SCRAMBLED} className={styles.cube} />}
              </span>
              <span className={styles.name}>{item.title}</span>
              <span className={styles.text}>{item.text}</span>
            </label>
          ))}
        </fieldset>
        <div className={styles.foot}>
          <p className={cx(styles.note, hasFailed && styles.failed)} role="status">
            {hasFailed
              ? t`Your answer could not be saved. Try again, or skip this.`
              : t`The course, all algorithms and the timer stay open to you.`}
          </p>
          <Button type="submit" loading={update.isPending} loadingLabel={t`Saving`}>
            <Trans>Continue</Trans>
          </Button>
        </div>
      </form>
    </main>
  );
}
