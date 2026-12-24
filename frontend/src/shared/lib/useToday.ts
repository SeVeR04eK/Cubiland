import { useSyncExternalStore } from 'react';

const today = () => new Date().toDateString();

function subscribe(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const waitForMidnight = () => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    // A moment late, because a timer that fires early would see the old day.
    timer = setTimeout(
      () => {
        onChange();
        waitForMidnight();
      },
      midnight.getTime() - now.getTime() + 1000,
    );
  };
  waitForMidnight();
  // The timers of a computer that sleeps stand still.
  document.addEventListener('visibilitychange', onChange);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onChange);
  };
}

/** The local day, such as "Thu Dec 24 2026", which changes at midnight while the page is open. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, today);
}
