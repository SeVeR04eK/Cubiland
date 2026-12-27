import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { LinkButton } from '@/shared/ui';

import styles from './NotLoaded.module.css';

/** In place of the achievements. The rest of the profile stays. */
export function NotLoaded({ isRetrying, onRetry }: { isRetrying: boolean; onRetry: () => void }) {
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <h2 className={styles.title}>
        <Trans>Your achievements did not load</Trans>
      </h2>
      <p role="alert" className={styles.text}>
        <Trans>
          They are safe. Check your connection, then{' '}
          <LinkButton disabled={isRetrying} onClick={onRetry}>
            {isRetrying ? t`loading again` : t`load them again`}
          </LinkButton>
          .
        </Trans>
      </p>
    </div>
  );
}
