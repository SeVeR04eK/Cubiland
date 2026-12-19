import { ButtonLink, EmptyState } from '@/shared/ui';

import styles from './StatePage.module.css';

export function NotFoundPage() {
  return (
    <main className={styles.page}>
      <EmptyState
        headingLevel={1}
        title="Page not found"
        description="The page you are looking for does not exist."
        action={<ButtonLink to="/">Go to the home page</ButtonLink>}
      />
    </main>
  );
}
