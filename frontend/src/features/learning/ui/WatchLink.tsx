import { Trans } from '@lingui/react/macro';
import { CirclePlay } from 'lucide-react';

import { useIsLocked } from '@/features/premium';
import { TextLink } from '@/shared/ui';

import styles from './WatchLink.module.css';

/** Leads to the video of a lesson, and says if it is part of Premium. */
export function WatchLink({ to }: { to: string }) {
  const isLocked = useIsLocked();
  return (
    <p className={styles.watch}>
      <CirclePlay size={22} aria-hidden="true" />
      <TextLink to={to}>
        <Trans>Watch this lesson</Trans>
      </TextLink>
      {isLocked && (
        <span className={styles.note}>
          <Trans>in Premium</Trans>
        </span>
      )}
    </p>
  );
}
