import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { type Account, accountQuery } from '@/features/identity';
import { loadFailure } from '@/shared/lib/loadFailure';
import { Button, ButtonLink, MatPage } from '@/shared/ui';

interface WithAccountProps {
  children: (account: Account) => ReactNode;
}

/** Waits for the account, because what a page asks for depends on whether it has a password. */
export function WithAccount({ children }: WithAccountProps) {
  const query = useQuery(accountQuery());
  const { hasFailed, isRetrying, retry } = loadFailure([query]);
  if (query.data) return children(query.data);
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="Your account did not load"
        text="Check your connection, then load it again."
        actions={
          <>
            <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
              Load it again
            </Button>
            <ButtonLink to="/account" kind="secondary">
              Go to your account
            </ButtonLink>
          </>
        }
      />
    );
  }
  return (
    <main data-ground="mat" style={{ flex: 1 }}>
      <p role="status" className="visually-hidden">
        Loading your account
      </p>
    </main>
  );
}
