const FACE_PAIRS = ['UD', 'LR', 'FB'];
const SUFFIXES = ['', "'", '2'];

/** Face turns, none of which adds to or takes back one before it. */
export function randomMoves(length: number): string {
  const pick = <T>(items: ArrayLike<T>) => items[Math.floor(Math.random() * items.length)] as T;

  const faces: string[] = [];
  while (faces.length < length) {
    const pair = pick(FACE_PAIRS);
    const face = pick(pair);
    // Turns of the same face, also with only its opposite between them, add up to one.
    const earlier = faces.at(-1) !== undefined && pair.includes(faces.at(-1) as string);
    if (earlier && (faces.at(-1) === face || pair.includes(faces.at(-2) ?? '-'))) continue;
    faces.push(face);
  }
  return faces.map((face) => face + pick(SUFFIXES)).join(' ');
}
