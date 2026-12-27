import { useEffect } from 'react';

/** Keeps the screen of a phone on, because nobody touches it during a video. */
export function useScreenAwake(isNeeded: boolean) {
  useEffect(() => {
    if (!isNeeded || !('wakeLock' in navigator)) return;
    // The page can be hidden and shown again before the first request is answered.
    const locks: WakeLockSentinel[] = [];
    let isOver = false;

    async function ask() {
      if (document.visibilityState !== 'visible') return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (isOver) await lock.release();
        else locks.push(lock);
      } catch {
        // A low battery is a reason to refuse. The video goes on all the same.
      }
    }

    void ask();
    // The browser lets go of it when the page is hidden.
    document.addEventListener('visibilitychange', ask);
    return () => {
      isOver = true;
      document.removeEventListener('visibilitychange', ask);
      for (const lock of locks) void lock.release();
    };
  }, [isNeeded]);
}
