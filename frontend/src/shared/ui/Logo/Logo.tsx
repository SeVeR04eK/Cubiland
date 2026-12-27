import { cx } from '@/shared/lib/cx';

import styles from './Logo.module.css';
import { SIGN, SIGN_SHAPES } from './sign';

/** The sign and the name of Cubiland, in the size of the bar they stand in. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx(styles.logo, className)}>
      <svg viewBox={`0 0 ${SIGN.width} ${SIGN.height}`} aria-hidden="true" className={styles.sign}>
        {SIGN_SHAPES.map(({ color, path }) => (
          <path key={color} fill={color} d={path} />
        ))}
      </svg>
      Cubiland
    </span>
  );
}
