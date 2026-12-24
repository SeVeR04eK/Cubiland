import type { ReactNode } from 'react';

import styles from './Hints.module.css';

/** Shown to those who have a keyboard or at least a mouse. */
export function ForKeyboard({ children }: { children: ReactNode }) {
  return <span className={styles.keyboard}>{children}</span>;
}

/** Shown on a device that is touched. */
export function ForTouch({ children }: { children: ReactNode }) {
  return <span className={styles.touch}>{children}</span>;
}

/** What to do before the first solve. */
export function StartHint({ inspects }: { inspects: boolean }) {
  return inspects ? (
    <>
      <ForKeyboard>Press the spacebar to start the inspection.</ForKeyboard>
      <ForTouch>Tap anywhere to start the inspection.</ForTouch>
    </>
  ) : (
    <>
      <ForKeyboard>Hold the spacebar, then release to start.</ForKeyboard>
      <ForTouch>Hold anywhere, then release to start.</ForTouch>
    </>
  );
}

/** What to do after a solve. */
export function NextHint({ inspects }: { inspects: boolean }) {
  return (
    <>
      <ForKeyboard>{inspects ? 'Press' : 'Hold'} the spacebar for the next solve.</ForKeyboard>
      <ForTouch>{inspects ? 'Tap' : 'Hold'} anywhere for the next solve.</ForTouch>
    </>
  );
}
