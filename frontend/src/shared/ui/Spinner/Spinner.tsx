import { LoaderCircle } from 'lucide-react';

import { cx } from '@/shared/lib/cx';

import styles from './Spinner.module.css';

interface SpinnerProps {
  size?: number;
  className?: string;
}

/**
 * Decorative loading indicator. It is hidden from assistive technology, so
 * pair it with visible busy text (the design's "Loading…" pattern).
 */
export function Spinner({ size = 20, className }: SpinnerProps) {
  return (
    <LoaderCircle
      aria-hidden="true"
      size={size}
      strokeWidth={2}
      className={cx(styles.spinner, className)}
    />
  );
}
