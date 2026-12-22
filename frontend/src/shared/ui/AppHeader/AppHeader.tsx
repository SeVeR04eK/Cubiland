import type { ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

import logoUrl from '@/shared/assets/cubiland-logo.png';
import { cx } from '@/shared/lib/cx';

import styles from './AppHeader.module.css';

export interface AppHeaderProps {
  /**
   * default: 64 px header of the signed-out screens. workspace: 56 px header
   * above the sidebar, with a smaller brand where the sidebar is collapsed.
   */
  variant?: 'default' | 'workspace';
  /** Links or controls at the right edge. */
  children?: ReactNode;
}

/** The design's global header: logo and wordmark on the left, actions on the right. */
export function AppHeader({ variant = 'default', children }: AppHeaderProps) {
  return (
    <header className={cx(styles.header, variant === 'workspace' && styles.workspace)}>
      <Link to="/" className={styles.brand}>
        <img src={logoUrl} alt="" width={35} height={40} className={styles.logo} />
        <span>Cubiland</span>
      </Link>
      {children}
    </header>
  );
}

/** Text link in the header. */
export function HeaderLink({ className, ...rest }: LinkProps) {
  return <Link {...rest} className={cx(styles.link, className)} />;
}
