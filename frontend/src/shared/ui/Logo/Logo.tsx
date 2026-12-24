import { cx } from '@/shared/lib/cx';

import styles from './Logo.module.css';

/** The sign and the name of Cubiland, in the size of the bar they stand in. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx(styles.logo, className)}>
      <svg viewBox="0 0 31 34" aria-hidden="true" className={styles.sign}>
        <path
          fill="#0045d4"
          d="M27.2 6.53l3.15 1.88a.89.89 0 0 1 0 1.52l-4.96 2.87a1.97 1.97 0 0 1-1.97 0l-6.99-3.97 4.11-2.37c2.22-1.29 4.44-1.26 6.67.07ZM8.31 13.54l-6.16 3.56a1.18 1.18 0 0 0-.59 1.02v-.02c0 .42.23.81.6 1.02l6.15 3.49v-9.07Z"
        />
        <path
          fill="#237af8"
          d="M14.34.32a2.4 2.4 0 0 1 2.45 0L27.21 6.53c-2.23-1.33-4.45-1.35-6.67-.07L2.15 17.1a1.18 1.18 0 0 0-.59 1.02v-.02c0 .42.23.81.6 1.02l12.35 7.01c.42.24.69.69.69 1.17l.04 5.9a.7.7 0 0 1-1.05.61l-12.94-7.3A2.4 2.4 0 0 1 .03 24.42V10.19c0-.85.44-1.63 1.17-2.06L14.34.32Z"
        />
        <path
          fill="#fff"
          d="M16.19 17.91c0-.5.27-.97.7-1.22l4.9-2.84a.78.78 0 0 1 1.17.68v9.62a.1.1 0 0 0 .16.1l6.87-3.86a.66.66 0 0 1 .99.58v3.98c0 .6-.32 1.15-.83 1.44l-12.76 7.43a.78.78 0 0 1-1.17-.68l-.03-15.23Z"
        />
      </svg>
      Cubiland
    </span>
  );
}
