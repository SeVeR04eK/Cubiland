import { formatNumber } from '@/shared/i18n';
import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Check } from 'lucide-react';
import { useState } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { distanceTo, formatTime, type Goal, goalTitle } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { Button, LinkButton } from '@/shared/ui';

import type { Overview } from '../model/useOverview';
import styles from './Goals.module.css';
import { GoalsDialog } from './GoalsDialog';

interface GoalsProps extends Pick<Overview, 'times' | 'solvesToday'> {
  goals: Goal[];
}

/** What the user wants to reach, and how far it is. */
export function Goals({ goals, times, solvesToday }: GoalsProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <section aria-labelledby="your-goals">
      <div className={styles.head}>
        <h2 id="your-goals" className={styles.heading}>
          <Trans>Your goals</Trans>
        </h2>
        {goals.length > 0 && (
          <LinkButton aria-label={t`Change your goals`} onClick={() => setIsOpen(true)}>
            <Trans>Change</Trans>
          </LinkButton>
        )}
      </div>
      {goals.length > 0 ? (
        <ul className={styles.rows}>
          {goals.map((goal) => (
            <li key={goal.kind} className={styles.row}>
              <span>{goalTitle(goal)}</span>
              <Distance goal={goal} distance={distanceTo(goal, { times, solvesToday })} />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className={styles.text}>
            <Trans>A time to beat, or a number of solves for each day.</Trans>
          </p>
          <Button kind="secondary" size="small" onClick={() => setIsOpen(true)}>
            <Trans>Set a goal</Trans>
          </Button>
        </>
      )}
      <GoalsDialog goals={goals} times={times} open={isOpen} onClose={() => setIsOpen(false)} />
    </section>
  );
}

interface DistanceProps {
  goal: Goal;
  distance: ReturnType<typeof distanceTo>;
}

function Distance({ goal: { kind }, distance }: DistanceProps) {
  const decimals = useTimeDecimals();
  const isDaily = kind === 'SOLVES_A_DAY';

  if (distance === 0) {
    return (
      <span className={cx(styles.distance, styles.reached)}>
        <Check aria-hidden="true" size={20} />
        {isDaily ? t`Done today` : t`Reached`}
      </span>
    );
  }
  if (distance == null) {
    return <span className={styles.distance}>{distance === null ? t`No time yet` : '–'}</span>;
  }
  // Rounded up, because "0.00 to go" would mean that the goal is reached.
  const unit = 10 ** (3 - decimals);
  const left = isDaily
    ? formatNumber(distance)
    : formatTime(Math.ceil(distance / unit) * unit, decimals);
  return (
    <span className={styles.distance}>
      <Trans>{left} to go</Trans>
    </span>
  );
}
