const WORDS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
  'twenty-one',
];
/** Larger numbers are quicker to read as digits. */
const LAST_WORD = 12;

/** A count as a sentence says it: "nine", but "13", unless words go on for longer. */
export function numberWord(count: number, last = LAST_WORD): string {
  return (count <= last && WORDS[count]) || String(count);
}

/** The same at the beginning of a sentence. */
export function numberWordCapital(count: number, last?: number): string {
  const word = numberWord(count, last);
  return word.charAt(0).toUpperCase() + word.slice(1);
}
