import { Link, type LinkProps } from 'react-router';

import { cx } from '@/shared/lib/cx';

import type { ButtonKind } from './Button';
import styles from './Button.module.css';

export interface ButtonLinkProps extends LinkProps {
  kind?: ButtonKind;
  fullWidth?: boolean;
}

/** A router link styled as a Button, for actions that navigate. */
export function ButtonLink({
  kind = 'primary',
  fullWidth = false,
  className,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link
      {...rest}
      className={cx(
        styles.button,
        styles[kind],
        styles.link,
        fullWidth && styles.fullWidth,
        className,
      )}
    />
  );
}
