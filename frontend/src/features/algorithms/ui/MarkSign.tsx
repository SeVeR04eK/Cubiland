import { Check } from 'lucide-react';

import type { Mark } from '../api/types';
import styles from './MarkSign.module.css';

/** A check for a case that is learned, and a sticker for one that is being learned. */
export function MarkSign({ mark }: { mark: Mark }) {
  if (mark === 'LEARNED') {
    return <Check aria-hidden="true" size={16} strokeWidth={3} className={styles.check} />;
  }
  return <span aria-hidden="true" className={styles.sticker} />;
}
