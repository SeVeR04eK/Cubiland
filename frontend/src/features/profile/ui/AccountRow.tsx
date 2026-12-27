import type { ReactNode } from 'react';

import styles from './AccountPage.module.css';

interface AccountRowProps {
  name: string;
  /** What can be done with it, at the end of the row. */
  action?: ReactNode;
  children: ReactNode;
}

/** One line about the account, inside a list of them. */
export function AccountRow({ name, action, children }: AccountRowProps) {
  return (
    <div className={styles.row}>
      <dt>{name}</dt>
      <dd>
        <span className={styles.value}>{children}</span>
        {action}
      </dd>
    </div>
  );
}
