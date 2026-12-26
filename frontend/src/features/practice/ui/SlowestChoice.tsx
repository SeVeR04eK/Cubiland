import { CasePicture } from '@/features/algorithms';
import type { LoginLocationState } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import { Button, ButtonLink, Skeleton, StatusMessage, TextLink } from '@/shared/ui';

import { countOf } from '@/shared/lib/countOf';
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
        <StatusMessage tone="error">Your times did not load.</StatusMessage>
        <div className={styles.actions}>
          <Button kind="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      </>
    );
  }

  if (cases && cases.length < MIN_SLOW_CASES) {
    return (
      <>
        <p className={styles.text}>
          {cases.length === 0
            ? 'There are no times to compare yet.'
            : `You have times for ${countOf(cases.length, 'case')} so far.`}{' '}
          This drill needs three cases that you have repeated against the clock.
        </p>
        <div className={styles.actions}>
          <ButtonLink to={drillPath('one-algorithm')} fullWidth={isPhone}>
            Repeat a case
          </ButtonLink>
        </div>
      </>
    );
  }

  return (
    <>
      {!isPhone && <h3 className={styles.title}>Cases</h3>}
      {cases ? (
        <ol aria-label="Your slowest cases" className={styles.cases}>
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
        It compares your times of many days, and those are only kept with a free account.
      </p>
      <div className={styles.actions}>
        <ButtonLink to="/register" state={state}>
          Create account
        </ButtonLink>
        <TextLink to="/login" state={state}>
          Sign in
        </TextLink>
      </div>
    </>
  );
}
