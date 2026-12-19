import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, NavLink, type NavLinkProps } from 'react-router';

import logoUrl from '@/shared/assets/cubiland-logo.png';
import { cx } from '@/shared/lib/cx';

import styles from './AppHeader.module.css';

export interface AppHeaderProps {
  /** Links or actions on the right, e.g. HeaderLink and HeaderButton. */
  children?: ReactNode;
  /** Accessible name of the navigation landmark around the children. */
  navLabel?: string;
}

/** The design's global header: logo and wordmark on the left, actions on the right. */
export function AppHeader({ children, navLabel = 'Account' }: AppHeaderProps) {
  return (
    <header className={styles.header}>
      <Link to="/" className={styles.brand}>
        <img src={logoUrl} alt="" width={35} height={40} className={styles.logo} />
        <span>Cubiland</span>
      </Link>
      {children && (
        <nav aria-label={navLabel} className={styles.nav}>
          {children}
        </nav>
      )}
    </header>
  );
}

/** Text link in the header, marked as the current page when it matches. */
export function HeaderLink({ className, ...rest }: NavLinkProps & { className?: string }) {
  return <NavLink {...rest} className={cx(styles.action, className)} />;
}

/** Text button in the header, styled like HeaderLink. */
export function HeaderButton({
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} type={type} className={cx(styles.action, styles.button, className)} />;
}

/** The "/" between header links. */
export function HeaderSeparator() {
  return (
    <span aria-hidden="true" className={styles.separator}>
      /
    </span>
  );
}
