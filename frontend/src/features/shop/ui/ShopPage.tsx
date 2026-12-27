import { ph, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useEffect, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router';

import { BigTime } from '@/features/solving';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { tryLook } from '@/shared/lib/look';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, Cube, toast } from '@/shared/ui';

import type { ItemId, Shop, ShopItem } from '../api/shopApi';
import { firstChoice, isItem, ITEMS, KINDS, kindOf, lookOf, shortName } from '../lib/items';
import { SCRAMBLED_CUBE } from '../lib/scrambledCube';
import { useItemActions } from '../model/useItemActions';
import { useShownTime } from '../model/useShownTime';
import { BuyDialog } from './BuyDialog';
import { ItemPicture } from './ItemPicture';
import { ItemState } from './ItemState';
import styles from './ShopPage.module.css';

/** Everything the shop has. The chosen item is shown large, on the page itself. */
export function ShopPage() {
  usePageTitle(t`Shop`);
  const shop = useOutletContext<Shop>();
  const [search] = useSearchParams();
  // The first choice stays when that item has been bought.
  const [first] = useState(() => firstChoice(shop.items));
  const wanted = search.get('item');
  const chosen = isItem(wanted) ? wanted : first;
  const item = shop.items.find((other) => other.item === chosen) ?? shop.items[0]!;

  useEffect(() => {
    tryLook(lookOf(item.item));
    return () => tryLook({});
  }, [item.item]);

  return (
    <>
      <Stage item={item} coins={shop.coins} />
      <div data-ground="sheet" className={styles.sheet}>
        {KINDS.map(({ kind, title }) => (
          <section key={kind} aria-labelledby={kind}>
            <h2 id={kind} className={styles.heading}>
              {title}
            </h2>
            <ul className={cx(styles.items, styles[kind.toLowerCase()])}>
              {shop.items
                .filter((other) => other.kind === kind)
                .map((other) => (
                  <li key={other.item}>
                    <Tile item={other} isChosen={other === item} />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** The page opens again with the item, at the top, where it is shown. */
function Tile({ item, isChosen }: { item: ShopItem; isChosen: boolean }) {
  return (
    <Link
      to={{ search: `?item=${item.item}` }}
      replace
      aria-current={isChosen || undefined}
      className={styles.tile}
    >
      <ItemPicture item={item.item} className={styles.picture} />
      <span className={styles.name}>{ITEMS[item.item].name}</span>{' '}
      <ItemState item={item} className={styles.state} />
    </Link>
  );
}

function Stage({ item, coins }: { item: ShopItem; coins: number }) {
  const time = useShownTime();
  const { title, text } = ITEMS[item.item];
  return (
    <section
      aria-labelledby="chosen"
      data-ground="mat"
      data-kind={kindOf(item.item).kind}
      className={styles.stage}
    >
      <BigTime text={time} className={styles.time} />
      <div className={styles.cube}>
        <Cube shadow state={SCRAMBLED_CUBE} />
      </div>
      <div className={styles.about}>
        <h1 id="chosen" className={styles.title}>
          {title}
        </h1>
        <p className={styles.text}>{text}</p>
      </div>
      <Actions key={item.item} item={item} coins={coins} />
    </section>
  );
}

function Actions({ item, coins }: { item: ShopItem; coins: number }) {
  const { use } = useItemActions();
  const [isAsking, setIsAsking] = useState(false);

  const handleUse = (id: ItemId) =>
    use.mutate(id, {
      onError: () =>
        toast.error(t`${ph({ item: shortName(id) })} could not be put to use`, {
          description: t`Check your connection, then try again.`,
        }),
    });

  return (
    <div className={styles.actions}>
      {item.is_in_use ? (
        <p className={styles.note}>
          <Trans>You use it now.</Trans>
        </p>
      ) : item.is_owned ? (
        <Button
          loading={use.isPending}
          loadingLabel={t`Changing`}
          onClick={() => handleUse(item.item)}
        >
          <Trans>Use {shortName(item.item)}</Trans>
        </Button>
      ) : (
        <>
          {item.is_on_sale ? (
            <Button onClick={() => setIsAsking(true)}>
              <Trans>Buy for {countOf(item.price, 'coin')}</Trans>
            </Button>
          ) : (
            <p className={styles.note}>
              <Trans>Not on sale at the moment.</Trans>
            </p>
          )}
          <ButtonLink to={`/timer?try=${item.item}`} kind="outline">
            <span>
              <Trans>
                Try it<span className={styles.largeOnly}> on the timer</span>
              </Trans>
            </span>
          </ButtonLink>
        </>
      )}
      <BuyDialog
        open={isAsking}
        item={item}
        coins={coins}
        onUse={() => handleUse(item.item)}
        onClose={() => setIsAsking(false)}
      />
    </div>
  );
}
