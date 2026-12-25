import type { Algorithm } from './algorithms';
import { type LastLayer, lastLayerOf } from './lastLayer';

/** The places of the top, of 0 to 8, as the hands hold them. */
const CORNERS: Record<number, string> = {
  0: 'back left',
  2: 'back right',
  6: 'front left',
  8: 'front right',
};
const EDGES: Record<number, string> = { 1: 'back', 3: 'left', 5: 'right', 7: 'front' };
const SIDES = ['front', 'right', 'back', 'left'] as const;

const placesOf = (names: Record<number, string>) => Object.keys(names).map(Number);
const list = (names: readonly string[]) => names.map((name) => `the ${name}`).join(' and ');

/** Where two corners stand: at one side, or at opposite ends of the top. */
function placeOfTwo(corners: readonly number[]): string {
  const names = corners.map((corner) => CORNERS[corner]!);
  const shared = SIDES.find((side) => names.every((name) => name.split(' ').includes(side)));
  return shared ? `the ${shared}` : list(names);
}

/** The sides that both of their corners show yellow on. */
const pairsOf = (layer: LastLayer) =>
  SIDES.filter((side) => layer[side].startsWith('Y') && layer[side].endsWith('Y'));

/** What is yellow already, and how to hold the cube for the moves of an OLL case. */
export function holdingOf(algorithm: Algorithm): string {
  const layer = lastLayerOf(algorithm);
  const isYellow = (place: number) => layer.top[place] === 'Y';
  const corners = placesOf(CORNERS).filter(isYellow);
  const edges = placesOf(EDGES).filter(isYellow);
  const pairs = pairsOf(layer);

  if (edges.length !== 2) {
    const isCross = edges.length === 4;
    switch (corners.length) {
      case 0: {
        const [first, second] = pairs;
        return (
          `${isCross ? 'The yellow cross is there, but no corner' : 'Only the middle is yellow'}. ` +
          `Hold the cube so that two yellow corners face the ${first}` +
          `${second ? ` and two the ${second}` : ''}.`
        );
      }
      case 1:
        return isCross
          ? `One yellow corner is already up. Hold it at the ${CORNERS[corners[0]!]}.`
          : `Only the middle and one corner are yellow. Hold the corner at the ${CORNERS[corners[0]!]}.`;
      case 2:
        return isCross
          ? `Two yellow corners are already up. Hold them at ${placeOfTwo(corners)}.`
          : `Only the middle and two corners are yellow. Hold the corners at ${placeOfTwo(corners)}.`;
      default:
        return 'The middle and all four corners are yellow. It is the same from every side.';
    }
  }

  const [from, to] = edges.map((edge) => EDGES[edge]!) as [string, string];
  const isLine = edges[0]! + edges[1]! === 8;
  const count = ['no corner', 'one corner', 'two corners', '', 'all four corners'][corners.length];
  const hold = isLine
    ? `Hold the line from ${from} to ${to}`
    : `Hold the edges at the ${from} and the ${to}`;
  let place = '';
  if (corners.length === 1) place = `, with the corner at the ${CORNERS[corners[0]!]}`;
  if (corners.length === 2) place = `, with the corners at ${placeOfTwo(corners)}`;
  // A line alone looks the same after half a turn, so its sides decide.
  if (corners.length === 0 && isLine && pairs.length === 1) {
    place = `, with two yellow corners facing the ${pairs[0]}`;
  }
  return `You see ${isLine ? 'a yellow line' : 'two yellow edges'} and ${count}. ${hold}${place}.`;
}
