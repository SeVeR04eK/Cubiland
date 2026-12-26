import { courseToContinue, lessonPath, nextLesson, useCourseList } from '@/features/learning';
import { ApiError } from '@/services/api';
import { countOf } from '@/shared/lib/countOf';
import { formatLongDay } from '@/shared/lib/formatDate';
import { numberWordCapital } from '@/shared/lib/numberWords';
import { Button, ButtonLink, Dialog, type DialogProps, toast } from '@/shared/ui';

import type { ShopItem } from '../api/shopApi';
import { cost, ITEMS, kindOf, named, shortName } from '../lib/items';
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
        toast.success(`${ITEMS[item.item].title} ${isMany(item) ? 'are' : 'is'} yours`);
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
                title: `Buy ${named(item.item)}?`,
                description: `${isMany(item) ? 'They cost' : 'It costs'} ${countOf(item.price, 'coin')}. You have ${coins}, so ${coins - item.price} are left.`,
                status:
                  buy.error && !isConflict(buy.error)
                    ? { tone: 'error', message: 'Nothing was bought. Try again in a moment.' }
                    : undefined,
                actions: (
                  <>
                    <Button
                      size="small"
                      loading={buy.isPending}
                      loadingLabel="Buying"
                      onClick={handleBuy}
                    >
                      Buy for {countOf(item.price, 'coin')}
                    </Button>
                    <Button kind="secondary" size="small" disabled={buy.isPending} onClick={close}>
                      Not now
                    </Button>
                  </>
                ),
              })}
    />
  );
}

const isMany = (item: ShopItem) => item.kind === 'DIGITS';
const isConflict = (error: Error) => error instanceof ApiError && error.status === 409;

type Content = Pick<DialogProps, 'title' | 'description' | 'actions'>;

const closeButton = (onClose: () => void) => (
  <Button kind="secondary" size="small" onClick={onClose}>
    Close
  </Button>
);

const alreadyYours = (item: ShopItem, onClose: () => void, onUse: () => void): Content => ({
  title: `${shortName(item.item)} ${isMany(item) ? 'are' : 'is'} already yours`,
  description:
    item.bought_at &&
    `You bought ${isMany(item) ? 'them' : 'it'} on ${formatLongDay(item.bought_at)}.`,
  actions: (
    <>
      <Button
        size="small"
        onClick={() => {
          onUse();
          onClose();
        }}
      >
        Use {shortName(item.item)}
      </Button>
      {closeButton(onClose)}
    </>
  ),
});

const notOnSale = (item: ShopItem, onClose: () => void): Content => ({
  title: `${shortName(item.item)} ${isMany(item) ? 'are' : 'is'} not on sale`,
  description: `If ${isMany(item) ? 'they come' : 'it comes'} back, you find ${isMany(item) ? 'them' : 'it'} in the shop under ${kindOf(item.item).title}.`,
  actions: (
    <Button size="small" onClick={onClose}>
      Back to the shop
    </Button>
  ),
});

const tooFewCoins = (item: ShopItem, coins: number, onClose: () => void): Content => {
  const short = item.price - coins;
  return {
    title: `${countOf(short, 'coin')} short`,
    description: (
      <>
        {cost(item.item)} {countOf(item.price, 'coin')} and you have {coins}.{' '}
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
  if (!lessons) return 'Achievements bring coins.';
  return lessons.count === 1
    ? 'One finished lesson is enough.'
    : `${numberWordCapital(lessons.count)} finished lessons are enough.`;
}

function WayToCoins({ short }: { short: number }) {
  const lessons = useLessonsFor(short);
  return (
    <ButtonLink size="small" to={lessons?.path ?? '/profile'}>
      {lessons ? `Go to lesson ${lessons.number}` : 'See your next achievements'}
    </ButtonLink>
  );
}
