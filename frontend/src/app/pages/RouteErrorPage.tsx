import { ButtonLink, ErrorState } from '@/shared/ui';

import styles from './StatePage.module.css';

// Shown when a route throws while rendering, so one broken screen does not
// blank the whole app.
export function RouteErrorPage() {
  return (
    <main className={styles.page}>
      <ErrorState
        headingLevel={1}
        description="An unexpected error occurred. Please try again."
        message="This page could not be displayed."
        onRetry={() => window.location.reload()}
        action={
          <ButtonLink kind="secondary" to="/">
            Go to the home page
          </ButtonLink>
        }
      />
    </main>
  );
}
