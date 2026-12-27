import { ph, plural, select, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { courseToContinue, lessonPath, nextLesson, useCourseList } from '@/features/learning';
import { ApiError } from '@/services/api';
import { countOf } from '@/shared/lib/countOf';
import { formatLongDay } from '@/shared/lib/formatDate';
import { numberWordCapital } from '@/shared/lib/numberWords';
import { Button, ButtonLink, Dialog, type DialogProps, toast } from '@/shared/ui';

import type { ShopItem } from '../api/shopApi';
import { ITEMS, kindOf, named, shortName } from '../lib/items';
import { useItemActions } from '../model/useItemActions';

/** What a completed lesson brings. */
const LESSON_COINS = 20;

interface BuyDialogProps {
  open: boolean;
  item: ShopItem;
  coins: number;
  onUse: () => void;
  onClose: () => void;
}

/**
 * Asks before the coins are spent. When the item cannot be bought, it says why;
 * that can also turn out only now, if it was bought or taken off sale elsewhere.
 */
export function BuyDialog({ open, item, coins, onUse, onClose }: BuyDialogProps) {
  const { buy } = useItemActions();
  const close = () => {
    if (buy.isPending) return;
    buy.reset();
    onClose();
  };
  const handleBuy = () =>
    buy.mutate(item.item, {
      onSuccess: () => {
        const { title } = ITEMS[item.item];
        toast.success(
          select(item.kind, { DIGITS: `${title} are yours`, other: `${title} is yours` }),
        );
        onClose();
      },
    });

  return (
    <Dialog
      open={open}
      onClose={close}
      {...(item.is_owned
        ? alreadyYours(item, close, onUse)
        : !item.is_on_sale
          ? notOnSale(item, close)
          : coins < item.price
            ? tooFewCoins(item, coins, close)
            : {
                title: t`Buy ${ph({ item: named(item.item) })}?`,
                description: whatIsLeft(item, coins),
                status:
                  buy.error && !isConflict(buy.error)
                    ? { tone: 'error', message: t`Nothing was bought. Try again in a moment.` }
                    : undefined,
                actions: (
                  <>
                    <Button
                      size="small"
                      loading={buy.isPending}
                      loadingLabel={t`Buying`}
                      onClick={handleBuy}
                    >
                      <Trans>Buy for {countOf(item.price, 'coin')}</Trans>
                    </Button>
                    <Button kind="secondary" size="small" disabled={buy.isPending} onClick={close}>
                      <Trans>Not now</Trans>
                    </Button>
                  </>
                ),
              })}
    />
  );
}

const isConflict = (error: Error) => error instanceof ApiError && error.status === 409;

function whatIsLeft({ kind, price }: ShopItem, coins: number): string {
  const cost = countOf(price, 'coin');
  const costs = select(kind, { DIGITS: `They cost ${cost}.`, other: `It costs ${cost}.` });
  const left = coins - price;
  return `${costs} ${t`You have ${coins}, so ${left} are left.`}`;
}

type Content = Pick<DialogProps, 'title' | 'description' | 'actions'>;

const closeButton = (onClose: () => void) => (
  <Button kind="secondary" size="small" onClick={onClose}>
    <Trans>Close</Trans>
  </Button>
);

const alreadyYours = (item: ShopItem, onClose: () => void, onUse: () => void): Content => ({
  title: select(item.kind, {
    DIGITS: `${shortName(item.item)} are already yours`,
    other: `${shortName(item.item)} is already yours`,
  }),
  description:
    item.bought_at &&
    select(item.kind, {
      DIGITS: `You bought them on ${formatLongDay(item.bought_at)}.`,
      other: `You bought it on ${formatLongDay(item.bought_at)}.`,
    }),
  actions: (
    <>
      <Button
        size="small"
        onClick={() => {
          onUse();
          onClose();
        }}
      >
        <Trans>Use {shortName(item.item)}</Trans>
      </Button>
      {closeButton(onClose)}
    </>
  ),
});

const notOnSale = (item: ShopItem, onClose: () => void): Content => ({
  title: select(item.kind, {
    DIGITS: `${shortName(item.item)} are not on sale`,
    other: `${shortName(item.item)} is not on sale`,
  }),
  description: select(item.kind, {
    DIGITS: `If they come back, you find them in the shop under ${kindOf(item.item).title}.`,
    other: `If it comes back, you find it in the shop under ${kindOf(item.item).title}.`,
  }),
  actions: (
    <Button size="small" onClick={onClose}>
      <Trans>Back to the shop</Trans>
    </Button>
  ),
});

const tooFewCoins = (item: ShopItem, coins: number, onClose: () => void): Content => {
  const short = item.price - coins;
  const { title } = ITEMS[item.item];
  const cost = countOf(item.price, 'coin');
  return {
    title: plural(short, { one: '# coin short', other: '# coins short' }),
    description: (
      <>
        {select(item.kind, {
          DIGITS: `${title} cost ${cost} and you have ${coins}.`,
          other: `The ${title} costs ${cost} and you have ${coins}.`,
        })}{' '}
        <WhatIsEnough short={short} />
      </>
    ),
    actions: (
      <>
        <WayToCoins short={short} />
        {closeButton(onClose)}
      </>
    ),
  };
};

/** The next lesson, if the lessons that are left bring the missing coins. */
function useLessonsFor(short: number) {
  const { entries } = useCourseList();
  const count = Math.ceil(short / LESSON_COINS);
  const left = (entries ?? []).flatMap(({ lessons, progress }) => {
    const done = progress?.lessons.filter(({ status }) => status === 'COMPLETED').length ?? 0;
    return lessons.slice(done);
  });
  const entry = courseToContinue(entries ?? []);
  const next = entry && nextLesson(entry.lessons, entry.progress);
  if (!entry || !next || left.length < count) return undefined;
  return {
    count,
    path: lessonPath(entry.course.id, next.id),
    number: entry.lessons.indexOf(next) + 1,
  };
}

function WhatIsEnough({ short }: { short: number }) {
  const lessons = useLessonsFor(short);
  if (!lessons) return t`Achievements bring coins.`;
  return plural(lessons.count, {
    one: `${numberWordCapital(lessons.count)} finished lesson is enough.`,
    other: `${numberWordCapital(lessons.count)} finished lessons are enough.`,
  });
}

function WayToCoins({ short }: { short: number }) {
  const lessons = useLessonsFor(short);
  return (
    <ButtonLink size="small" to={lessons?.path ?? '/profile'}>
      {lessons ? t`Go to lesson ${lessons.number}` : t`See your next achievements`}
    </ButtonLink>
  );
}
