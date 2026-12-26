import { BigTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { FIRST_LOOK } from '@/shared/lib/look';
import { Cube } from '@/shared/ui';

import type { ItemId } from '../api/shopApi';
import { kindOf, lookOf } from '../lib/items';
import { SCRAMBLED_CUBE } from '../lib/scrambledCube';
import styles from './ItemPicture.module.css';

/** An item for itself: digits and mats with a time, a sticker set as a cube. */
export function ItemPicture({ item, className }: { item: ItemId; className?: string }) {
  const { digits, mat, stickers } = { ...FIRST_LOOK, ...lookOf(item) };
  const { kind } = kindOf(item);
  return kind === 'STICKERS' ? (
    <span data-stickers={stickers} className={cx(styles.cube, className)}>
      <Cube state={SCRAMBLED_CUBE} ground="sheet" />
    </span>
  ) : (
    <span
      data-ground="mat"
      data-digits={digits}
      data-mat={mat}
      aria-hidden="true"
      className={cx(styles.mat, className)}
    >
      <BigTime
        text={kind === 'DIGITS' ? '12.34' : '0.00'}
        className={cx(styles.time, kind === 'MAT' && styles.zero)}
      />
    </span>
  );
}
