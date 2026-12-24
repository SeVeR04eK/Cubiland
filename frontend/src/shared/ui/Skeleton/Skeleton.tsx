import type { CSSProperties } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Skeleton.module.css';

export interface SkeletonProps {
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
  className?: string;
}

/**
 * Gray shape in place of content that is loading. It is hidden from assistive
 * technology, so say what is loading in a text with role="status" as well.
 */
export function Skeleton({ width = '100%', height = 18, className }: SkeletonProps) {
  return (
    <span aria-hidden="true" className={cx(styles.skeleton, className)} style={{ width, height }} />
  );
}
