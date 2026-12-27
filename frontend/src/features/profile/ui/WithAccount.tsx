import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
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
        title={t`Your account did not load`}
        text={t`Check your connection, then load it again.`}
        actions={
          <>
            <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
              <Trans>Load it again</Trans>
            </Button>
            <ButtonLink to="/account" kind="secondary">
              <Trans>Go to your account</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }
  return (
    <main data-ground="mat" style={{ flex: 1 }}>
      <p role="status" className="visually-hidden">
        <Trans>Loading your account</Trans>
      </p>
    </main>
  );
}
