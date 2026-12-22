import type { HTMLAttributes, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import { Spinner } from '../Spinner/Spinner';
import styles from './Card.module.css';

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Element to render; use section or article when the card has a title. */
  as?: 'div' | 'section' | 'article';
  title?: ReactNode;
  /** Heading level of the title; it is styled as H2 at any level. */
  headingLevel?: 2 | 3 | 4;
  description?: ReactNode;
  /** Supporting metadata shown last, in Caption style. */
  meta?: ReactNode;
  /** Adds hover and focus styles for a card that acts as one control. */
  interactive?: boolean;
  /** Replaces the content with busy text while it loads. */
  loading?: boolean;
  loadingLabel?: string;
}

/** Surface for grouped content: 12 px radius, 20 px padding, subtle border. */
export function Card({
  as: Element = 'div',
  title,
  headingLevel = 3,
  description,
  meta,
  interactive = false,
  loading = false,
  loadingLabel = 'Loading content…',
  className,
  children,
  ...rest
}: CardProps) {
  const Heading = `h${headingLevel}` as const;

  return (
    <Element
      {...rest}
      className={cx(styles.card, interactive && styles.interactive, className)}
      aria-busy={loading || rest['aria-busy']}
    >
      {title && <Heading className={styles.title}>{title}</Heading>}
      {description && <p className={styles.description}>{description}</p>}
      {loading ? (
        <p className={styles.loading}>
          <Spinner />
          {loadingLabel}
        </p>
      ) : (
        children
      )}
      {meta && <p className={styles.meta}>{meta}</p>}
    </Element>
  );
}
