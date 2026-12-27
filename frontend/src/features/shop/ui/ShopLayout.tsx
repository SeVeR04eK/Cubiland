import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { Outlet } from 'react-router';

import { countOf } from '@/shared/lib/countOf';
import { loadFailure } from '@/shared/lib/loadFailure';
import { Button, MatPage, Skeleton, Tabs } from '@/shared/ui';

import { type Shop, shopQuery } from '../api/shopApi';
import { CoinIcon } from './CoinIcon';
import styles from './ShopLayout.module.css';

const TABS = [
  { to: '/shop', label: t`Shop`, end: true },
  { to: '/shop/yours', label: t`Yours` },
];

/** The shop and what the user has from it, below their coins. */
export function ShopLayout() {
  const query = useQuery(shopQuery());
  const failure = loadFailure([query]);
  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <Tabs label={t`Shop`} tabs={TABS} />
        <p className={styles.coins}>
          <CoinIcon size={20} />
          {query.data ? countOf(query.data.coins, 'coin') : <Skeleton width={78} height={20} />}
        </p>
      </div>
      {query.data ? (
        <Outlet context={query.data satisfies Shop} />
      ) : failure.hasFailed ? (
        <MatPage
          cube="stuck"
          title={t`The shop did not open`}
          text={t`Your coins and everything you bought are safe. Check your connection, then try again.`}
          actions={
            <Button loading={failure.isRetrying} loadingLabel={t`Loading`} onClick={failure.retry}>
              <Trans>Load it again</Trans>
            </Button>
          }
        />
      ) : (
        <div data-ground="mat" className={styles.loading}>
          <p role="status" className="visually-hidden">
            <Trans>Loading the shop</Trans>
          </p>
        </div>
      )}
    </main>
  );
}
