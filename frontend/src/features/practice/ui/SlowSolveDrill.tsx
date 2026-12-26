import { useEffect, useRef, useState } from 'react';

import { ForKeyboard, ForTouch, useHoldTimer, useScrambles } from '@/features/solving';
import { useTimerSettings } from '@/features/settings';
import { cx } from '@/shared/lib/cx';
import { Button } from '@/shared/ui';

import type { Drill } from '../lib/drills';
import { useFinishDrill } from '../model/finishedDrill';
import { Answers } from './Answers';
import styles from './Drills.module.css';
import { DrillFrame } from './DrillFrame';
import { ScrambleStage } from './ScrambleStage';

/** The longest time the API accepts, a day; only a forgotten solve gets there. */
const MAX_DURATION_MS = 86_400_000;

/** One solve that is timed without showing it, because the time does not matter before the end. */
export function SlowSolveDrill({ drill }: { drill: Drill }) {
  const scrambles = useScrambles();
  const moves = scrambles.scramble.status === 'ready' ? scrambles.scramble.moves : null;
  const [solvedIn, setSolvedIn] = useState<number | null>(null);
  const finish = useFinishDrill(drill);
  const question = useRef<HTMLHeadingElement>(null);

  // It starts as the user is used to. There is nothing to inspect against, and any key ends it.
  const settings = useTimerSettings();
  const { attempt, onToggleClick } = useHoldTimer({
    settings: { ...settings, inspection: 'OFF', stop_trigger: 'ANY_KEY', timed_steps: 'OFF' },
    disabled: moves === null || solvedIn !== null,
    onInspect: () => {},
    onFinish: ({ durationMs }) => setSolvedIn(Math.min(durationMs, MAX_DURATION_MS)),
  });

  useEffect(() => {
    if (solvedIn !== null) question.current?.focus();
  }, [solvedIn]);

  if (attempt.phase === 'running') {
    return (
      <DrillFrame drill={drill} bare>
        <div className={styles.solving}>
          <h1 className={styles.reminder}>Look ahead, not down</h1>
          <p role="status" className={styles.hint}>
            <ForKeyboard>Press any key when the cube is solved.</ForKeyboard>
            <ForTouch>Tap anywhere when the cube is solved.</ForTouch>
          </p>
          <Button kind="secondary" onClick={onToggleClick}>
            The cube is solved
          </Button>
        </div>
      </DrillFrame>
    );
  }

  if (solvedIn !== null && moves !== null) {
    return (
      <DrillFrame drill={drill}>
        <ScrambleStage scrambles={scrambles} title="Did your hands ever wait?" titleRef={question}>
          <p>A stop is any moment in which you looked for a piece and turned nothing.</p>
          <Answers
            answers={['No, never', 'Yes, I stopped']}
            onAnswer={(index) => finish([{ moves, succeeded: index === 0 }], solvedIn)}
            className={styles.actions}
          />
        </ScrambleStage>
      </DrillFrame>
    );
  }

  return (
    <DrillFrame drill={drill}>
      <ScrambleStage scrambles={scrambles} title="Turn slowly and never stop">
        <p>
          Scramble your cube with green in front and white on top. While your hands do one step,
          look for the pieces of the next.
        </p>
        <div className={cx(styles.actions, styles.begin)}>
          <Button aria-disabled={moves === null} onClick={onToggleClick}>
            Start the solve
          </Button>
          <p className={cx(styles.hint, attempt.phase === 'armed' && styles.armed)}>
            <ForKeyboard>
              {attempt.phase === 'armed'
                ? 'Release to start'
                : attempt.phase === 'holding'
                  ? 'Keep holding'
                  : 'or hold the spacebar'}
            </ForKeyboard>
          </p>
        </div>
      </ScrambleStage>
    </DrillFrame>
  );
}
