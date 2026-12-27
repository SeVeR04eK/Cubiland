import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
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
      ? t`Press the button of your timer to start the inspection.`
      : t`Put your hands on your timer, then lift them to start.`;
  }
  if (device === 'cube') {
    return inspects ? (
      <>
        <Trans>
          Scramble your cube. <ForKeyboard>Then the spacebar starts the inspection.</ForKeyboard>
          <ForTouch>Then a tap starts the inspection.</ForTouch>
        </Trans>
      </>
    ) : (
      t`Scramble your cube. The clock starts with your first turn.`
    );
  }
  return inspects ? (
    <>
      <ForKeyboard>
        <Trans>Press the spacebar to start the inspection.</Trans>
      </ForKeyboard>
      <ForTouch>
        <Trans>Tap anywhere to start the inspection.</Trans>
      </ForTouch>
    </>
  ) : (
    <>
      <ForKeyboard>
        <Trans>Hold the spacebar, then release to start.</Trans>
      </ForKeyboard>
      <ForTouch>
        <Trans>Hold anywhere, then release to start.</Trans>
      </ForTouch>
    </>
  );
}

/** What to do after a solve. */
export function NextHint({ inspects, puzzle }: HintProps) {
  const device = useStartingDevice(puzzle);
  if (device === 'timer') {
    return inspects
      ? t`Press the button of your timer for the next solve.`
      : t`Put your hands on your timer for the next solve.`;
  }
  if (device === 'cube') return t`Scramble your cube for the next solve.`;
  return (
    <>
      <ForKeyboard>
        {inspects
          ? t`Press the spacebar for the next solve.`
          : t`Hold the spacebar for the next solve.`}
      </ForKeyboard>
      <ForTouch>
        {inspects ? t`Tap anywhere for the next solve.` : t`Hold anywhere for the next solve.`}
      </ForTouch>
    </>
  );
}
