/** A time as the large clock shows it: what is after the point is smaller. */
export function clockParts(text: string): { whole: string; fraction: string } {
  const point = text.indexOf('.');
  return point < 0
    ? { whole: text, fraction: '' }
    : { whole: text.slice(0, point), fraction: text.slice(point) };
}

/** The same for a time in one size, as a field shows it. */
export const fieldWidth = (text: string): string => `calc(${roomFor(text)})`;

/** The room for a text, with the widths of the digits in use from looks.css. */
function roomFor(text: string): string {
  const marks = [...text].filter((character) => /[.:]/.test(character)).length;
  return `${text.length - marks} * var(--digit-width) + ${marks} * var(--mark-width)`;
}

/**
 * How wide a time is, in parts of its type size, so that a long one can be
 * smaller. It is a value for the styles, because the digits in use decide it.
 */
export function clockWidth(text: string): string {
  const { whole, fraction } = clockParts(text);
  return `calc(${roomFor(whole)} + var(--fraction-size) * (${roomFor(fraction)}))`;
}
