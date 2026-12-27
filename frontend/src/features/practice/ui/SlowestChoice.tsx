import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { CasePicture } from '@/features/algorithms';
import type { LoginLocationState } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import { Button, ButtonLink, Skeleton, StatusMessage, TextLink } from '@/shared/ui';

import { type Drill, drillPath } from '../lib/drills';
import { inWords } from '../lib/timesTexts';
import { MIN_SLOW_CASES, useSlowestCases } from '../model/useSlowestCases';
import styles from './SlowestChoice.module.css';

interface SlowestChoiceProps {
  drill: Drill;
  isPhone: boolean;
}

/** The cases that "Your slowest cases" repeats. The times choose them, not the user. */
export function SlowestChoice({ drill, isPhone }: SlowestChoiceProps) {
  const decimals = useTimeDecimals();
  const { signedIn, cases, hasFailed, retry } = useSlowestCases();

  if (!signedIn) return <NoTimes slug={drill.slug} />;

  if (hasFailed) {
    return (
      <>
        <StatusMessage tone="error">
          <Trans>Your times did not load.</Trans>
        </StatusMessage>
        <div className={styles.actions}>
          <Button kind="secondary" onClick={retry}>
            <Trans>Try again</Trans>
          </Button>
        </div>
      </>
    );
  }

  if (cases && cases.length < MIN_SLOW_CASES) {
    return (
      <>
        <p className={styles.text}>
          {plural(cases.length, {
            0: 'There are no times to compare yet.',
            one: 'You have times for # case so far.',
            other: 'You have times for # cases so far.',
          })}{' '}
          <Trans>This drill needs three cases that you have repeated against the clock.</Trans>
        </p>
        <div className={styles.actions}>
          <ButtonLink to={drillPath('one-algorithm')} fullWidth={isPhone}>
            <Trans>Repeat a case</Trans>
          </ButtonLink>
        </div>
      </>
    );
  }

  return (
    <>
      {!isPhone && (
        <h3 className={styles.title}>
          <Trans>Cases</Trans>
        </h3>
      )}
      {cases ? (
        <ol aria-label={t`Your slowest cases`} className={styles.cases}>
          {cases.map(({ algorithm, usualMs }) => (
            <li key={algorithm.id}>
              <CasePicture algorithm={algorithm} />
              <p className={styles.name}>{algorithm.name}</p>
              <p className={styles.time}>{inWords(usualMs, decimals)}</p>
            </li>
          ))}
        </ol>
      ) : (
        <Skeleton className={styles.loading} />
      )}
      <div className={styles.actions}>
        <ButtonLink to={drillPath(drill.slug, 'run')} fullWidth={isPhone}>
          {drill.start}
        </ButtonLink>
      </div>
    </>
  );
}

function NoTimes({ slug }: { slug: string }) {
  const state: LoginLocationState = { from: drillPath(slug) };
  return (
    <>
      <p className={styles.text}>
        <Trans>
          It compares your times of many days, and those are only kept with a free account.
        </Trans>
      </p>
      <div className={styles.actions}>
        <ButtonLink to="/register" state={state}>
          <Trans>Create account</Trans>
        </ButtonLink>
        <TextLink to="/login" state={state}>
          <Trans>Sign in</Trans>
        </TextLink>
      </div>
    </>
  );
}
