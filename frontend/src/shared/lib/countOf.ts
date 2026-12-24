/** A number of things in words: "1 solve", "1,284 solves". */
export function countOf(value: number, name: string): string {
  return `${value.toLocaleString('en-GB')} ${value === 1 ? name : `${name}s`}`;
}
