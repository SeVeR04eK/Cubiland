import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { CubeState } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { numberWord } from '@/shared/lib/numberWords';
import { Button, Cube, Skeleton, TurningCube, type TurningCubeHandle } from '@/shared/ui';

import { createMovePlayer, type MovePlayer, restProgress } from '../lib/movePlayer';
import type { LessonMove } from '../lib/moves';
import styles from './LessonPlayer.module.css';

/** A cube without colours. */
const PLAIN = Object.fromEntries(
  ['U', 'D', 'F', 'B', 'L', 'R'].map((face) => [face, 'X'.repeat(9)]),
) as unknown as CubeState;

function playLabel(count: number): string {
  if (count === 1) return 'Play the move';
  return count === 2 ? 'Play both' : `Play all ${numberWord(count)}`;
}

/**
 * The moves of a lesson on a cube that the reader can turn. Expects at least
 * one move, and the same list for as long as the lesson is shown.
 */
export function LessonPlayer({ moves }: { moves: LessonMove[] }) {
  const cube = useRef<TurningCubeHandle>(null);
  const player = useRef<MovePlayer>(null);
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const created = createMovePlayer(moves, {
      show: (pose) => cube.current?.show(pose),
      onSelect: setSelected,
      onPlaying: setPlaying,
    });
    player.current = created;
    return () => created.stop();
  }, [moves]);

  const { state, move } = moves[0]!;

  return (
    <section aria-label="The moves on the cube" className={styles.player}>
      <TurningCube
        ref={cube}
        initial={{ state, move, progress: restProgress(move) }}
        arrow
        shadow
        label={`Move ${selected + 1}: ${moves[selected]!.move}`}
        className={styles.cube}
      />
      {/* All of them are there, so that the longest one decides how much room they get. */}
      <div aria-live={playing ? 'off' : 'polite'} className={styles.descriptions}>
        {moves.map((item, index) => (
          <p
            key={index}
            aria-hidden={index !== selected}
            className={cx(styles.description, index !== selected && styles.other)}
          >
            <strong className={styles.letter}>{item.move}</strong>
            <span>{item.description}</span>
          </p>
        ))}
      </div>
      {moves.length > 1 && (
        <ol className={styles.strip}>
          {moves.map((item, index) => (
            <li key={index}>
              <button
                type="button"
                aria-label={`Move ${index + 1}: ${item.move}`}
                aria-current={index === selected ? 'step' : undefined}
                className={styles.tile}
                onClick={() => player.current?.select(index)}
              >
                <Cube
                  state={item.state}
                  move={item.move}
                  progress={restProgress(item.move)}
                  fit
                  className={styles.tileCube}
                />
                {item.move}
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className={styles.controls}>
        {moves.length > 1 && (
          <Button
            kind="secondary"
            size="small"
            aria-label="Previous move"
            icon={<SkipBack size={20} />}
            onClick={() => player.current?.previous()}
          />
        )}
        <Button
          size="small"
          icon={playing ? <Pause size={18} /> : <Play size={18} />}
          onClick={() => (playing ? player.current?.pause() : player.current?.play())}
        >
          {/* Both labels are there, so that the button keeps its width. */}
          <span className={styles.labels}>
            <span aria-hidden={playing} className={cx(playing && styles.other)}>
              {playLabel(moves.length)}
            </span>
            <span aria-hidden={!playing} className={cx(!playing && styles.other)}>
              Pause
            </span>
          </span>
        </Button>
        {moves.length > 1 && (
          <Button
            kind="secondary"
            size="small"
            aria-label="Next move"
            icon={<SkipForward size={20} />}
            onClick={() => player.current?.next()}
          />
        )}
      </div>
    </section>
  );
}

/** A plain cube and shapes where the player will stand. */
export function LessonPlayerLoading() {
  return (
    <div className={styles.player}>
      <Cube state={PLAIN} className={styles.cube} />
      <div className={styles.descriptions}>
        <Skeleton className={styles.descriptionShape} />
      </div>
      <div className={styles.strip}>
        {[1, 2, 3, 4].map((tile) => (
          <Skeleton key={tile} className={cx(styles.tile, styles.tileShape)} />
        ))}
      </div>
      <Skeleton className={cx(styles.controls, styles.controlsShape)} />
    </div>
  );
}
