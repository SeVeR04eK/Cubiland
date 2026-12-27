import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Repeat2, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { cubeStateFromMoves, invertMoves, SOLVED_CUBE, splitMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { Button, Choice, TurningCube, type TurningCubeHandle } from '@/shared/ui';

import { randomMoves } from '../lib/randomMoves';
import styles from './Moves.module.css';

/** Six moves of each kind, so that the page stays as it is when another one is chosen. */
const KINDS = [
  {
    value: 'faces',
    label: t`Faces`,
    text: t`Each letter turns one face a quarter turn clockwise. An apostrophe turns it back, a 2 turns it twice.`,
    moves: [
      { sign: 'R', name: t`Right` },
      { sign: 'U', name: t`Up` },
      { sign: 'F', name: t`Front` },
      { sign: 'L', name: t`Left` },
      { sign: 'D', name: t`Down` },
      { sign: 'B', name: t`Back` },
    ],
  },
  {
    value: 'wide',
    label: t`Wide`,
    text: t`With a w, the layer behind the face turns with it, so two layers move at once.`,
    moves: [
      { sign: 'Rw', name: t`Right, two` },
      { sign: 'Uw', name: t`Up, two` },
      { sign: 'Fw', name: t`Front, two` },
      { sign: 'Lw', name: t`Left, two` },
      { sign: 'Dw', name: t`Down, two` },
      { sign: 'Bw', name: t`Back, two` },
    ],
  },
  {
    value: 'slices',
    label: t`Slices`,
    text: t`A slice is a layer in the middle. M turns like L, E like D and S like F.`,
    moves: [
      { sign: 'M', name: t`Middle` },
      { sign: 'E', name: t`Equator` },
      { sign: 'S', name: t`Standing` },
      { sign: "M'", name: t`And back` },
      { sign: "E'", name: t`And back` },
      { sign: "S'", name: t`And back` },
    ],
  },
  {
    value: 'cube',
    label: t`Cube`,
    text: t`Small letters turn the whole cube in your hands: x like R, y like U and z like F.`,
    moves: [
      { sign: 'x', name: t`Like R` },
      { sign: 'y', name: t`Like U` },
      { sign: 'z', name: t`Like F` },
      { sign: "x'", name: t`And back` },
      { sign: "y'", name: t`And back` },
      { sign: "z'", name: t`And back` },
    ],
  },
] as const;

type Kind = (typeof KINDS)[number];
/** The cube waits in the middle of its first move, to show what a letter does. */
const FIRST = { move: 'R', progress: 34 / 90 };
/** Milliseconds for a quarter turn while the cube is mixed. */
const QUICK = 130;

/** A cube that every kind of move can be tried on. */
export function Moves() {
  const cubeRef = useRef<TurningCubeHandle>(null);
  /** The moves up to now. The first one is completed with the first press. */
  const [moves, setMoves] = useState([FIRST.move]);
  const [isWaiting, setIsWaiting] = useState(true);
  const [turning, setTurning] = useState<string | null>(FIRST.move);
  const [isMixing, setIsMixing] = useState(false);
  const [value, setValue] = useState<Kind['value']>('faces');
  const kind = KINDS.find((item) => item.value === value)!;
  /** A turn back or a half turn belongs to its letter, unless it has a button of its own. */
  const lit =
    kind.moves.find(({ sign }) => sign === turning)?.sign ?? turning?.replace(/[2']$/, '');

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
          onMove={setTurning}
          onRest={() => {
            setTurning(null);
            setIsMixing(false);
          }}
        />
      </div>
      <div className={styles.text}>
        <h2 className={styles.title}>
          <Trans>Every move has a letter</Trans>
        </h2>
        <Choice
          label={t`Kind of move`}
          options={KINDS}
          value={value}
          onChange={setValue}
          className={styles.kinds}
        />
        {/* All of them are there, so that the longest one decides how much room they get. */}
        <div aria-live="polite" className={styles.leads}>
          {KINDS.map((item) => (
            <p
              key={item.value}
              aria-hidden={item !== kind}
              className={cx(styles.lead, item !== kind && styles.other)}
            >
              {item.text}
            </p>
          ))}
        </div>
      </div>
      <div className={styles.controls}>
        <div role="group" aria-label={t`Turn the cube`} className={styles.letters}>
          {kind.moves.map(({ sign, name }) => (
            <button
              key={sign}
              type="button"
              className={cx(styles.letter, sign === lit && styles.turning)}
              onClick={() => {
                setIsMixing(false);
                turn([sign]);
              }}
            >
              <span className={styles.sign}>{sign}</span> {name}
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
            <Trans>Turn it back</Trans>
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
            <Trans>Mix it up</Trans>
          </Button>
        </div>
      </div>
    </section>
  );
}
