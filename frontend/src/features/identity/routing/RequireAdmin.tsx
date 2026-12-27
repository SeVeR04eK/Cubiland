import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Outlet } from 'react-router';

import { loadFailure } from '@/shared/lib/loadFailure';
import { Button, MatPage } from '@/shared/ui';

import { accountQuery } from '../api/accountQuery';

/**
 * Layout route for the pages of administrators, inside of `RequireAuth`. Others see
 * the fallback, as if there was no such page.
 */
export function RequireAdmin({ fallback }: { fallback: ReactNode }) {
  const account = useQuery(accountQuery());
  const { hasFailed, isRetrying, retry } = loadFailure([account]);

  if (account.data) return account.data.is_admin ? <Outlet /> : fallback;
  if (!hasFailed) {
    return (
      <p role="status" className="visually-hidden">
        <Trans>Loading the page</Trans>
      </p>
    );
  }
  return (
    <MatPage
      cube="stuck"
      title={t`The page did not load`}
      text={t`Your account could not be checked. Check your connection, then try again.`}
      actions={
        <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
          <Trans>Load it again</Trans>
        </Button>
      }
    />
  );
}
