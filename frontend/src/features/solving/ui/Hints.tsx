import type { ReactNode } from 'react';

import type { Puzzle } from '@/shared/lib/puzzles';

import { useStartingDevice } from '../model/connectedDevice';
import styles from './Hints.module.css';

/** Shown to those who have a keyboard or at least a mouse. */
export function ForKeyboard({ children }: { children: ReactNode }) {
  return <span className={styles.keyboard}>{children}</span>;
}

/** Shown on a device that is touched. */
export function ForTouch({ children }: { children: ReactNode }) {
  return <span className={styles.touch}>{children}</span>;
}

interface HintProps {
  inspects: boolean;
  puzzle?: Puzzle;
}

/** What to do before the first solve. */
export function StartHint({ inspects, puzzle }: HintProps) {
  const device = useStartingDevice(puzzle);
  if (device === 'timer') {
    return inspects
      ? 'Press the button of your timer to start the inspection.'
      : 'Put your hands on your timer, then lift them to start.';
  }
  if (device === 'cube') {
    return inspects ? (
      <>
        Scramble your cube. <ForKeyboard>Then the spacebar starts the inspection.</ForKeyboard>
        <ForTouch>Then a tap starts the inspection.</ForTouch>
      </>
    ) : (
      'Scramble your cube. The clock starts with your first turn.'
    );
  }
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
export function NextHint({ inspects, puzzle }: HintProps) {
  const device = useStartingDevice(puzzle);
  if (device === 'timer') {
    return inspects
      ? 'Press the button of your timer for the next solve.'
      : 'Put your hands on your timer for the next solve.';
  }
  if (device === 'cube') return 'Scramble your cube for the next solve.';
  return (
    <>
      <ForKeyboard>{inspects ? 'Press' : 'Hold'} the spacebar for the next solve.</ForKeyboard>
      <ForTouch>{inspects ? 'Tap' : 'Hold'} anywhere for the next solve.</ForTouch>
    </>
  );
}
