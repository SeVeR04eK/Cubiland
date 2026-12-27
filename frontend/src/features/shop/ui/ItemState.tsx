import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Check } from 'lucide-react';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';

import type { ShopItem } from '../api/shopApi';
import { CoinIcon } from './CoinIcon';
import styles from './ItemState.module.css';

/** Whether the user has an item, or else what it costs. */
export function ItemState({ item, className }: { item: ShopItem; className?: string }) {
  if (item.is_owned) {
    return (
      <span className={cx(styles.state, styles.owned, className)}>
        <Check aria-hidden="true" size={18} strokeWidth={2.25} className={styles.check} />
        {item.is_in_use ? t`In use` : t`Yours`}
      </span>
    );
  }
  if (!item.is_on_sale) {
    return (
      <span className={cx(styles.state, styles.quiet, className)}>
        <Trans>Not on sale</Trans>
      </span>
    );
  }
  return (
    <span className={cx(styles.state, className)}>
      <CoinIcon size={17} />
      <span aria-hidden="true">{item.price}</span>
      <span className="visually-hidden">{countOf(item.price, 'coin')}</span>
    </span>
  );
}
