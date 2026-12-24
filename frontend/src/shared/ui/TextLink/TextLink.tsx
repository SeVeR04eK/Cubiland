import type { ButtonHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router';

import { cx } from '@/shared/lib/cx';

import styles from './TextLink.module.css';

/** Underlined link in the colour of its ground. */
export function TextLink({ className, ...rest }: LinkProps) {
  return <Link {...rest} className={cx(styles.link, className)} />;
}

/** An action that looks like a link, such as "Use another address". */
export function LinkButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={cx(styles.link, styles.button, className)} />;
}
