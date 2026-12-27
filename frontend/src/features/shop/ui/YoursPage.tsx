import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useOutletContext } from 'react-router';

import { BigTime } from '@/features/solving';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, Cube, TextLink, toast } from '@/shared/ui';

import type { ItemId, Shop } from '../api/shopApi';
import { ITEMS, KINDS, shortName } from '../lib/items';
import { SCRAMBLED_CUBE } from '../lib/scrambledCube';
import { useItemActions } from '../model/useItemActions';
import { useShownTime } from '../model/useShownTime';
import { ItemPicture } from './ItemPicture';
import { ItemState } from './ItemState';
import styles from './YoursPage.module.css';

/** What the user has, beside how the timer looks with what is in use. */
export function YoursPage() {
  usePageTitle(t`Yours`);
  const { items } = useOutletContext<Shop>();
  const time = useShownTime();
  const { use } = useItemActions();

  const handleUse = (item: ItemId) =>
    use.mutate(item, {
      onError: () =>
        toast.error(t`${shortName(item)} could not be put to use`, {
          description: t`Check your connection, then try again.`,
        }),
    });

  return (
    <div className={styles.page}>
      <section aria-labelledby="now" data-ground="mat" className={styles.now}>
        <h1 id="now" className={styles.heading}>
          <Trans>Your timer now</Trans>
        </h1>
        <BigTime text={time} className={styles.time} />
        <div className={styles.cube}>
          <Cube shadow state={SCRAMBLED_CUBE} />
        </div>
      </section>
      <div data-ground="sheet" className={styles.sheet}>
        {KINDS.map(({ kind, title }) => (
          <section key={kind} aria-labelledby={kind}>
            <h2 id={kind} className={styles.heading}>
              {title}
            </h2>
            <ul className={styles.items}>
              {items
                .filter((item) => item.kind === kind && item.is_owned)
                .map((item) => (
                  <li key={item.item} className={styles.item}>
                    <ItemPicture
                      item={item.item}
                      className={kind === 'STICKERS' ? styles.stickers : styles.picture}
                    />
                    <span className={styles.name}>{ITEMS[item.item].name}</span>
                    {item.is_in_use ? (
                      <ItemState item={item} />
                    ) : (
                      <Button
                        kind="secondary"
                        size="small"
                        loading={use.isPending && use.variables === item.item}
                        loadingLabel={t`Changing`}
                        aria-label={t`Use ${shortName(item.item)}`}
                        onClick={() => handleUse(item.item)}
                      >
                        <span>
                          <Trans>
                            Use<span className={styles.largeOnly}> {shortName(item.item)}</span>
                          </Trans>
                        </span>
                      </Button>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
        <p>
          <TextLink to="/shop">
            <Trans>Look for more in the shop</Trans>
          </TextLink>
        </p>
      </div>
    </div>
  );
}
