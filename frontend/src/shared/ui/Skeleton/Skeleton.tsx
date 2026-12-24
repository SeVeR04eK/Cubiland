import type { CSSProperties } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Skeleton.module.css';

export interface SkeletonProps {
  /** All of the room by default, or as wide as its class says. */
  width?: CSSProperties['width'];
  /** A line of text by default, or as high as its class says. */
  height?: CSSProperties['height'];
  className?: string;
}

/**
 * Gray shape in place of content that is loading. It is hidden from assistive
 * technology, so say what is loading in a text with role="status" as well.
 */
export function Skeleton({ width, height, className }: SkeletonProps) {
  return (
    <span aria-hidden="true" className={cx(styles.skeleton, className)} style={{ width, height }} />
  );
}
