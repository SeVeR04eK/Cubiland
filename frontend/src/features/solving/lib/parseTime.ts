import { MAX_DURATION_MS } from './formatTime';

const TIME = /^(?:(?:(\d+):)?(\d{1,2}):)?(\d+)(?:[.,](\d{1,3}))?$/;

/**
 * Reads a typed time like "9.87", "1:02.45" or "12", in milliseconds. Three
 * digits and more without a point end with the hundredths, so that "10245" is
 * the same as "1:02.45". Null for anything else, and for no time at all.
 */
export function parseTime(text: string): number | null {
  const typed = text.trim();
  const digits = /^\d{3,}$/.test(typed);
  const match = TIME.exec(digits ? withMarks(typed) : typed);
  if (!match) return null;

  const [, hours, minutes, seconds, fraction = ''] = match;
  if (minutes !== undefined && (seconds!.length > 2 || Number(seconds) > 59)) return null;
  if (hours !== undefined && Number(minutes) > 59) return null;
  const ms =
    (Number(hours ?? 0) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds)) * 1000 +
    Number(fraction.padEnd(3, '0'));
  return ms > 0 && ms <= MAX_DURATION_MS ? ms : null;
}

/** "10245" becomes "1:02.45", as the clocks at competitions are read. */
const withMarks = (digits: string) =>
  digits
    .replace(/^0+(?=\d{3})/, '')
    .replace(/(\d{2})$/, '.$1')
    .replace(/(\d)(?=(\d{2})+\.)/g, '$1:');
