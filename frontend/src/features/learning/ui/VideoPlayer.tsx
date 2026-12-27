import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Maximize, Minimize, Pause, Play, RotateCcw } from 'lucide-react';
import { type CSSProperties, type KeyboardEvent, useRef, useState } from 'react';

import { cx } from '@/shared/lib/cx';
import { prefersReducedMotion } from '@/shared/lib/prefersReducedMotion';
import { IconButton, TurningCube, type TurningCubeHandle } from '@/shared/ui';

import { imageUrl } from '../lib/imageUrl';
import { clock, indexAt, moveAt, poseAt, type Video } from '../lib/video';
import { useFullscreen } from '../model/useFullscreen';
import { usePlayback } from '../model/usePlayback';
import { useScreenAwake } from '../model/useScreenAwake';
import styles from './VideoPlayer.module.css';

const SPEEDS = [1, 0.5, 1.5, 2];
/** How far an arrow key goes, in milliseconds. */
const STEP = 5000;

/** What the page shows at a moment, apart from the cube and the bar. */
function shownAt(video: Video, time: number) {
  const scene = indexAt(video.scenes, time);
  return {
    scene,
    move: moveAt(video.scenes[scene]!, time),
    mark: indexAt(video.marks, time),
    clock: clock(time),
    isOver: time >= video.duration,
  };
}

interface VideoPlayerProps {
  /** With at least one move, and the same object for as long as the player is shown. */
  video: Video;
  label: string;
  playsAtOnce?: boolean;
  className?: string;
}

/** Plays the script of a video on a cube, with its text as captions. */
export function VideoPlayer({ video, label, playsAtOnce = false, className }: VideoPlayerProps) {
  const { scenes, marks, duration } = video;
  const frame = useRef<HTMLElement>(null);
  const cube = useRef<TurningCubeHandle>(null);
  const bar = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(() => shownAt(video, 0));

  // The cube and the bar change with every frame, so they do not go through React.
  function show(time: number) {
    const next = shownAt(video, time);
    setShown((before) =>
      Object.entries(next).every(([key, value]) => before[key as keyof typeof next] === value)
        ? before
        : next,
    );
    cube.current?.show(poseAt(scenes[next.scene]!, time, prefersReducedMotion()));
    bar.current?.style.setProperty('--time', String(time));
    if (slider.current) slider.current.value = String(time);
  }

  const { playing, speed, setSpeed, seek, skip, toggle } = usePlayback({
    duration,
    playsAtOnce,
    show,
  });
  const fullscreen = useFullscreen(frame);
  useScreenAwake(playing);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === ' ') toggle();
    else if (event.key === 'ArrowRight') skip(STEP);
    else if (event.key === 'ArrowLeft') skip(-STEP);
    else return;
    event.preventDefault();
  }

  const { caption, moves, picture } = scenes[shown.scene]!;
  const mark = marks[shown.mark]!;
  const length = clock(duration);
  const [playLabel, PlayIcon] = playing
    ? ([t`Pause`, Pause] as const)
    : shown.isOver
      ? ([t`Play again`, RotateCcw] as const)
      : ([t`Play`, Play] as const);

  return (
    <section
      ref={frame}
      aria-label={label}
      data-ground="mat"
      className={cx(styles.player, className)}
    >
      {/* The button below does the same for those who use no pointer. */}
      <div className={styles.stage} onClick={toggle}>
        <div className={styles.picture}>
          <TurningCube
            ref={cube}
            initial={poseAt(scenes[0]!, 0)}
            arrow
            shadow
            className={cx(styles.cube, picture && styles.hidden)}
          />
          {picture && (
            <img src={imageUrl(picture.src)} alt={picture.alt} className={styles.image} />
          )}
        </div>
        <div className={styles.text}>
          <p className={styles.moves}>
            {moves.map(({ move }, index) => (
              <span key={index} className={cx(index === shown.move && styles.current)}>
                {move}{' '}
              </span>
            ))}
          </p>
          <p lang="en">{caption}</p>
        </div>
      </div>
      <div className={styles.controls}>
        <IconButton
          variant="ghost"
          label={playLabel}
          icon={<PlayIcon size={22} />}
          onClick={toggle}
        />
        <div
          ref={bar}
          // There is room for the names of moves on every screen.
          data-short={marks.every(({ title }) => title.length <= 3) || undefined}
          className={styles.bar}
          style={{ '--time': 0 } as CSSProperties}
        >
          <ol aria-hidden="true" className={styles.marks}>
            {marks.map(({ title, start, end }, index) => (
              <li
                key={index}
                className={cx(index === shown.mark && styles.current)}
                style={
                  {
                    '--start': start,
                    '--length': end - start,
                    flexGrow: end - start,
                  } as CSSProperties
                }
              >
                <span className={styles.track} />
                <span className={styles.name}>
                  <span>{title}</span>
                </span>
              </li>
            ))}
          </ol>
          <input
            ref={slider}
            type="range"
            aria-label={t`Position`}
            aria-valuetext={t`${shown.clock} of ${length}, ${mark.title}`}
            min={0}
            max={duration}
            step="any"
            defaultValue={0}
            className={styles.slider}
            onChange={(event) => seek(event.target.valueAsNumber)}
            onKeyDown={onKeyDown}
          />
        </div>
        <span className={styles.time}>
          <Trans>
            {shown.clock} of {length}
          </Trans>
        </span>
        <button
          type="button"
          aria-label={t`Speed: ${speed}×`}
          className={styles.speed}
          onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)}
        >
          {speed}×
        </button>
        {fullscreen.isPossible && (
          <IconButton
            variant="ghost"
            label={fullscreen.isFull ? t`Leave full screen` : t`Full screen`}
            icon={fullscreen.isFull ? <Minimize size={20} /> : <Maximize size={20} />}
            onClick={fullscreen.toggle}
          />
        )}
      </div>
    </section>
  );
}
