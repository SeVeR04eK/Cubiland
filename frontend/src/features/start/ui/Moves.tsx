import { Repeat2, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { cubeStateFromMoves, invertMoves, SOLVED_CUBE, splitMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { randomMoves } from '@/shared/lib/dailyScramble';
import { Button, TurningCube, type TurningCubeHandle } from '@/shared/ui';

import styles from './Moves.module.css';

const FACES = [
  { letter: 'R', name: 'Right' },
  { letter: 'U', name: 'Up' },
  { letter: 'F', name: 'Front' },
  { letter: 'L', name: 'Left' },
  { letter: 'D', name: 'Down' },
  { letter: 'B', name: 'Back' },
];
/** The cube waits in the middle of its first move, to show what a letter does. */
const FIRST = { move: 'R', progress: 34 / 90 };
/** Milliseconds for a quarter turn while the cube is mixed. */
const QUICK = 130;

/** Six buttons that turn a cube, one for each letter. */
export function Moves() {
  const cubeRef = useRef<TurningCubeHandle>(null);
  /** The moves up to now. The first one is completed with the first press. */
  const [moves, setMoves] = useState([FIRST.move]);
  const [isWaiting, setIsWaiting] = useState(true);
  const [turning, setTurning] = useState<string | null>(FIRST.move);
  const [isMixing, setIsMixing] = useState(false);

  function turn(next: string[]) {
    setIsWaiting(false);
    if (isWaiting && next[0] === FIRST.move) {
      setMoves(next);
      cubeRef.current?.turn(next.join(' '));
      return;
    }
    setMoves([...moves, ...next]);
    cubeRef.current?.turn([...(isWaiting ? moves : []), ...next].join(' '));
  }

  function turnBack() {
    const last = moves.at(-1);
    if (!last) return;
    setIsMixing(false);
    setMoves(moves.slice(0, -1));
    const back = invertMoves(last);
    if (isWaiting) {
      setIsWaiting(false);
      // The same picture, as a turn in the other direction.
      cubeRef.current?.show({
        state: cubeStateFromMoves(last),
        move: back,
        progress: 1 - FIRST.progress,
      });
    }
    cubeRef.current?.turn(back);
  }

  return (
    <section data-ground="mat" className={styles.moves}>
      <div className={styles.picture}>
        <TurningCube
          ref={cubeRef}
          initial={{ state: SOLVED_CUBE, ...FIRST }}
          arrow
          shadow
          quarterTurn={isMixing ? QUICK : undefined}
          className={styles.cube}
          onMove={(move) => setTurning(move.charAt(0))}
          onRest={() => {
            setTurning(null);
            setIsMixing(false);
          }}
        />
      </div>
      <div className={styles.text}>
        <h2 className={styles.title}>Six letters, every move</h2>
        <p className={styles.lead}>
          Each letter turns one face a quarter turn clockwise. An apostrophe turns it back, a 2
          turns it twice.<span className={styles.largeOnly}> Try them.</span>
        </p>
      </div>
      <div className={styles.controls}>
        <div role="group" aria-label="Turn a face" className={styles.letters}>
          {FACES.map(({ letter, name }) => (
            <button
              key={letter}
              type="button"
              className={cx(styles.letter, letter === turning && styles.turning)}
              onClick={() => {
                setIsMixing(false);
                turn([letter]);
              }}
            >
              <span className={styles.sign}>{letter}</span> {name}
            </button>
          ))}
        </div>
        <div className={styles.actions}>
          <Button
            kind="secondary"
            size="small"
            icon={<Undo2 size={18} />}
            aria-disabled={moves.length === 0}
            onClick={turnBack}
          >
            Turn it back
          </Button>
          <Button
            kind="secondary"
            size="small"
            icon={<Repeat2 size={18} />}
            onClick={() => {
              setIsMixing(true);
              turn(splitMoves(randomMoves(10)));
            }}
          >
            Mix it up
          </Button>
        </div>
      </div>
    </section>
  );
}
