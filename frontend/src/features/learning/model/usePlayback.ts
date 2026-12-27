import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface PlaybackOptions {
  /** In milliseconds. */
  duration: number;
  playsAtOnce: boolean;
  /** Shows this moment. It runs once per frame, so keep it cheap. */
  show: (time: number) => void;
}

/** The time of a video, which runs while it is played. */
export function usePlayback({ duration, playsAtOnce, show }: PlaybackOptions) {
  const [playing, setPlaying] = useState(playsAtOnce);
  const [speed, setSpeed] = useState(1);
  const time = useRef(0);
  const showRef = useRef(show);
  useLayoutEffect(() => {
    showRef.current = show;
  });

  function seek(to: number) {
    time.current = Math.min(Math.max(to, 0), duration);
    showRef.current(time.current);
  }

  useEffect(() => {
    if (!playing) return;
    let before: number | undefined;
    let request = requestAnimationFrame(function frame(now) {
      // A tab in the background gets no frames; do not jump when it returns.
      const step = Math.min(now - (before ?? now), 100);
      before = now;
      time.current = Math.min(time.current + step * speed, duration);
      showRef.current(time.current);
      if (time.current < duration) request = requestAnimationFrame(frame);
      else setPlaying(false);
    });
    return () => cancelAnimationFrame(request);
  }, [playing, speed, duration]);

  return {
    playing,
    speed,
    setSpeed,
    seek,
    /** Moves on or back by some milliseconds. */
    skip: (by: number) => seek(time.current + by),
    toggle() {
      if (!playing && time.current >= duration) seek(0);
      setPlaying(!playing);
    },
  };
}
