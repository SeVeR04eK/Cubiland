import { useState } from 'react';

import { useScrambles } from '@/features/solving';

import type { Drill } from '../lib/drills';
import { type ScrambleAttempt, useFinishDrill } from '../model/finishedDrill';
import { Answers } from './Answers';
import styles from './Drills.module.css';
import { DrillFrame } from './DrillFrame';
import { ScrambleStage } from './ScrambleStage';

/** As many as the lesson asks for (BR-PRC-002). */
const SCRAMBLES = 3;

/** Three crosses on fresh scrambles. The user says how each one went. */
export function WhiteCrossDrill({ drill }: { drill: Drill }) {
  const scrambles = useScrambles();
  const [attempts, setAttempts] = useState<ScrambleAttempt[]>([]);
  const finish = useFinishDrill(drill);
  const { scramble } = scrambles;

  function answer(index: number) {
    if (scramble.status !== 'ready' || attempts.length === SCRAMBLES) return;
    const all = [...attempts, { moves: scramble.moves, succeeded: index === 0 }];
    setAttempts(all);
    if (all.length === SCRAMBLES) finish(all);
    else scrambles.next();
  }

  return (
    <DrillFrame
      drill={drill}
      progress={{
        unit: 'Scramble',
        total: SCRAMBLES,
        done: attempts.map(({ succeeded }) => succeeded),
      }}
    >
      <ScrambleStage scrambles={scrambles} title="Plan the whole cross first">
        <p>
          Scramble your cube with green in front and white on top. Look until you know every turn of
          the cross, then build it without stopping.
        </p>
        <Answers
          answers={['Built in one go', 'I had to stop']}
          disabled={scramble.status !== 'ready'}
          onAnswer={answer}
          className={styles.actions}
        />
      </ScrambleStage>
    </DrillFrame>
  );
}
