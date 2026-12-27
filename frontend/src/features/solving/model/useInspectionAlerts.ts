import { t } from '@lingui/core/macro';
import { useEffect, useState } from 'react';

import { beep } from '../lib/sound';

/** As the judge calls out in a competition. */
const ALERTS = [
  { atMs: 8_000, text: t`8 seconds`, beeps: 1 },
  { atMs: 12_000, text: t`12 seconds`, beeps: 2 },
];
const SHOWN_MS = 2_000;

/**
 * Beeps after 8 and 12 seconds of inspection and returns the text to show for
 * a moment. `from` is when the inspection began, on the clock of
 * performance.now(), or null for no alerts.
 */
export function useInspectionAlerts(from: number | null): string | null {
  const [alert, setAlert] = useState<string | null>(null);

  useEffect(() => {
    if (from === null) return;
    const inspected = performance.now() - from;
    const timers = ALERTS.filter(({ atMs }) => atMs > inspected).flatMap(
      ({ atMs, text, beeps }) => [
        setTimeout(() => {
          setAlert(text);
          beep(beeps);
        }, atMs - inspected),
        setTimeout(() => setAlert(null), atMs + SHOWN_MS - inspected),
      ],
    );
    return () => {
      timers.forEach(clearTimeout);
      setAlert(null);
    };
  }, [from]);

  return alert;
}
