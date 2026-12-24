/** A time as the large clock shows it: what is after the point is smaller. */
export function clockParts(text: string): { whole: string; fraction: string } {
  const point = text.indexOf('.');
  return point < 0
    ? { whole: text, fraction: '' }
    : { whole: text.slice(0, point), fraction: text.slice(point) };
}

/** The widest a character of the clock gets, in parts of its type size. */
const WIDTHS: Record<string, number> = { ':': 0.24, '.': 0.24 };
const LETTER = 0.622;
/** How large the part after the point is, as in the styles. */
const FRACTION = 0.62;

const widthOf = (text: string) =>
  [...text].reduce((sum, character) => sum + (WIDTHS[character] ?? LETTER), 0);

/** How wide a time is, in parts of its type size, so that a long one can be smaller. */
export function clockWidth(text: string): number {
  const { whole, fraction } = clockParts(text);
  return Number((widthOf(whole) + FRACTION * widthOf(fraction)).toFixed(3));
}
