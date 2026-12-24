import type { ReactNode } from 'react';

import { Logo } from '@/shared/ui';

import styles from './AppLayout.module.css';

/**
 * The app before it has a session or a page to show. The logo stands where the
 * real bar has it, so that nothing moves when the app appears.
 */
export function BareLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.layout}>
      <div data-ground="mat" className={styles.bar}>
        <Logo />
      </div>
      {children}
    </div>
  );
}
