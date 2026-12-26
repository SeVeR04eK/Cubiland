import type { ReactNode } from 'react';

import { Button, MatPage } from '@/shared/ui';

import styles from './AdminPage.module.css';

/** The white sheet that every page of the panel is on. */
export function AdminPage({ children }: { children: ReactNode }) {
  return (
    <main data-ground="sheet" className={styles.page}>
      {children}
    </main>
  );
}

/** In place of a page while it is loaded. */
export function AdminLoading({ what }: { what: string }) {
  return (
    <AdminPage>
      <p role="status" className={styles.loading}>
        Loading {what}
      </p>
    </AdminPage>
  );
}

interface AdminFailureProps {
  title: string;
  isRetrying: boolean;
  retry: () => void;
}

export function AdminFailure({ title, isRetrying, retry }: AdminFailureProps) {
  return (
    <MatPage
      cube="stuck"
      title={title}
      text="Nothing is lost. Check your connection, then load it again."
      actions={
        <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
          Load it again
        </Button>
      }
    />
  );
}
