import { Star } from 'lucide-react';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';

import styles from './StarCount.module.css';

/** What an achievement is worth. */
export function StarCount({ stars, className }: { stars: number; className?: string }) {
  return (
    <span className={cx(styles.count, className)}>
      <Star aria-hidden="true" size={18} strokeWidth={1.8} className={styles.star} />
      <span aria-hidden="true">{stars}</span>
      <span className="visually-hidden">{countOf(stars, 'star')}</span>
    </span>
  );
}
