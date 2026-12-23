import styles from './FocusModeLabel.module.css';

/** Takes the place of the header's controls while a page is in focus mode. */
export function FocusModeLabel() {
  return <p className={styles.label}>Focus mode</p>;
}
