import { LinkButton } from '@/shared/ui';

import styles from './NotLoaded.module.css';

/** In place of the achievements. The rest of the profile stays. */
export function NotLoaded({ isRetrying, onRetry }: { isRetrying: boolean; onRetry: () => void }) {
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <h2 className={styles.title}>Your achievements did not load</h2>
      <p role="alert" className={styles.text}>
        They are safe. Check your connection, then{' '}
        <LinkButton disabled={isRetrying} onClick={onRetry}>
          {isRetrying ? 'loading again' : 'load them again'}
        </LinkButton>
        .
      </p>
    </div>
  );
}
