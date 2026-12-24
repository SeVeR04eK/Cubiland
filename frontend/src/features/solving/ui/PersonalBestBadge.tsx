import styles from './PersonalBestBadge.module.css';

/** Marks the fastest of all the user's solves wherever it is shown. */
export function PersonalBestBadge() {
  return (
    <abbr title="Personal best" className={styles.badge}>
      PB
    </abbr>
  );
}
