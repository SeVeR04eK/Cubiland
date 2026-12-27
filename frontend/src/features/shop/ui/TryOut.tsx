import { Trans } from '@lingui/react/macro';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';

import { tryLook } from '@/shared/lib/look';
import { TextLink } from '@/shared/ui';

import { isItem, lookOf, named } from '../lib/items';
import styles from './TryOut.module.css';

/** Shows the page with an item of the shop, as long as its address names one. */
export function TryOut() {
  const [search] = useSearchParams();
  const wanted = search.get('try');
  const item = isItem(wanted) ? wanted : null;

  useEffect(() => {
    if (!item) return;
    tryLook(lookOf(item));
    return () => tryLook({});
  }, [item]);

  if (!item) return null;
  return (
    <p data-ground="mat" className={styles.bar}>
      <Trans>
        Trying {named(item)}. <TextLink to={`/shop?item=${item}`}>Back to the shop</TextLink>
      </Trans>
    </p>
  );
}
