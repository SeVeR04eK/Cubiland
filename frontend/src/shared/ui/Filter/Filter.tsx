import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Filter.module.css';

export interface FilterProps {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
  className?: string;
}

/** Narrows a page on the mat down to one part of its content. */
export function Filter({ selected, onSelect, children, className }: FilterProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(styles.filter, className)}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}
