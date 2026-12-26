import type { Algorithm } from './algorithms';
import { type LastLayer, lastLayerOf } from './lastLayer';
import { pairOf } from './pair';

/** The places of the top, of 0 to 8, as the hands hold them. */
const CORNERS: Record<number, string> = {
  0: 'back left',
  2: 'back right',
  6: 'front left',
  8: 'front right',
};
const EDGES: Record<number, string> = { 1: 'back', 3: 'left', 5: 'right', 7: 'front' };
const SIDES = ['front', 'right', 'back', 'left'] as const;
type Side = (typeof SIDES)[number];

const placesOf = (names: Record<number, string>) => Object.keys(names).map(Number);
/** "the front, the right and the back" */
function list(names: readonly string[]): string {
  const all = names.map((name) => `the ${name}`);
  return [all.slice(0, -1).join(', '), all.at(-1)].filter(Boolean).join(' and ');
}

/** Where two corners stand: at one side, or at opposite ends of the top. */
function placeOfTwo(corners: readonly number[]): string {
  const names = corners.map((corner) => CORNERS[corner]!);
  const shared = SIDES.find((side) => names.every((name) => name.split(' ').includes(side)));
  return shared ? `the ${shared}` : list(names);
}

/** The sides that both of their corners show yellow on. */
const pairsOf = (layer: LastLayer) =>
  SIDES.filter((side) => layer[side].startsWith('Y') && layer[side].endsWith('Y'));

/** What is yellow already on the top. */
function topOf(layer: LastLayer) {
  const isYellow = (place: number) => layer.top[place] === 'Y';
  const corners = placesOf(CORNERS).filter(isYellow);
  const edges = placesOf(EDGES).filter(isYellow);
  const isLine = edges.length === 2 && edges[0]! + edges[1]! === 8;
  const pairs = pairsOf(layer);
  // Without a corner, a dot, a cross and a line look the same after half a turn.
  const areSidesNeeded =
    corners.length === 0 && (edges.length !== 2 || (isLine && pairs.length === 1));
  return { corners, edges, isLine, pairs, areSidesNeeded };
}

/** What is yellow already, and how to hold the cube for the moves of an OLL case. */
export function holdingOf(algorithm: Algorithm): string {
  const { corners, edges, isLine, pairs, areSidesNeeded } = topOf(lastLayerOf(algorithm));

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
  const count = ['no corner', 'one corner', 'two corners', '', 'all four corners'][corners.length];
  const hold = isLine
    ? `Hold the line from ${from} to ${to}`
    : `Hold the edges at the ${from} and the ${to}`;
  let place = '';
  if (corners.length === 1) place = `, with the corner at the ${CORNERS[corners[0]!]}`;
  if (corners.length === 2) place = `, with the corners at ${placeOfTwo(corners)}`;
  if (areSidesNeeded) {
    place = `, with two yellow corners facing the ${pairs[0]}`;
  }
  return `You see ${isLine ? 'a yellow line' : 'two yellow edges'} and ${count}. ${hold}${place}.`;
}

/** Where the yellow of the corners is that are not up yet. It tells cases with the same top apart. */
function cornersBeside(layer: LastLayer): string {
  const sides = SIDES.flatMap((side) => {
    const [first, , last] = layer[side];
    return [first, last].filter((color) => color === 'Y').map(() => side);
  });
  const single = sides.filter((side) => sides.indexOf(side) === sides.lastIndexOf(side));
  const { pairs, areSidesNeeded } = topOf(layer);

  if (sides.length === 0) return '';
  if (sides.length === 3) {
    return `The yellow of the other three corners faces ${list(single)}.`;
  }
  if (sides.length === 2) {
    return pairs[0]
      ? `The yellow of the other two corners faces the ${pairs[0]}.`
      : `The yellow of the other two corners faces ${list(single)}.`;
  }
  // The text on how to hold the case has named the pairs already.
  if (areSidesNeeded) return pairs[1] ? '' : `The other two face ${list(single)}.`;
  return pairs[1]
    ? `Two yellow corners face the ${pairs[0]} and two the ${pairs[1]}.`
    : `Two yellow corners face the ${pairs[0]}, and the other two ${list(single)}.`;
}

/** How the three stickers of the last layer look on one side. */
type Look =
  | { kind: 'finished' | 'corners' | 'mixed' }
  /** Two stickers of one colour, at the end that touches another side. */
  | { kind: 'block'; at: Side };

function lookOf(layer: LastLayer, side: Side): Look {
  const [first, middle, last] = layer[side];
  const [start, end]: [Side, Side] =
    side === 'front' || side === 'back' ? ['left', 'right'] : ['back', 'front'];
  if (first === middle && middle === last) return { kind: 'finished' };
  if (first === last) return { kind: 'corners' };
  if (first === middle) return { kind: 'block', at: start };
  if (middle === last) return { kind: 'block', at: end };
  return { kind: 'mixed' };
}

const opposite = (side: Side) => SIDES[(SIDES.indexOf(side) + 2) % 4]!;
/** "the front" but "the left side", as people say it. */
const spoken = (side: Side) =>
  side === 'front' || side === 'back' ? `the ${side}` : `the ${side} side`;

/** What the sides of a PLL case show, without turning the cube. */
function sidesOf(layer: LastLayer): string {
  const looks = SIDES.map((side) => ({ side, ...lookOf(layer, side) }));
  const named = (kind: Look['kind']) =>
    looks.filter((look) => look.kind === kind).map(({ side }) => side);
  const [finished] = named('finished');
  const corners = named('corners');
  const blocks = looks.flatMap((look) => (look.kind === 'block' ? [look] : []));

  if (finished && corners.length > 0) {
    const facing = opposite(finished);
    const owner = corners.find((side) => layer[side][0] === layer[facing][1])!;
    return (
      `The ${finished} side is finished. On the others, a different edge sits between two matching corners. ` +
      `On ${spoken(facing)}, that edge has the colour of ${spoken(owner)}.`
    );
  }
  if (finished && blocks.length > 0) {
    const touching = blocks.find(({ at }) => at === finished)!;
    return (
      `Three matching stickers on the ${finished} side and a block of two on every other side. ` +
      `The block on ${spoken(touching.side)} touches the finished side.`
    );
  }
  if (finished) {
    return `The ${finished} side is finished. No other side has two matching stickers.`;
  }
  if (corners.length === 4) {
    const isOpposite = layer.front[1] === layer.back[0];
    return `Every side has two matching corners. The edge between them has the colour of ${isOpposite ? 'the opposite' : 'a neighbouring'} side.`;
  }

  const [pair] = corners;
  if (pair) {
    const intro = `Two matching corners with a different edge between them sit on the ${pair} side.`;
    const [first, second] = blocks;
    if (first && second) {
      const areBeside = first.side === opposite(second.side);
      return areBeside
        ? `${intro} Next to them, on ${list([first.side, second.side])}, are two blocks of two.`
        : `${intro} ${capital(list([first.side, second.side]))} have a block of two each.`;
    }
    const { side, at } = first!;
    if (side === opposite(pair)) {
      return `${intro} The only block of two is on ${spoken(side)}, towards the ${at}.`;
    }
    return `${intro} The only block of two is on ${spoken(side)}, ${at === pair ? 'next to' : 'away from'} them.`;
  }

  const [first, second] = blocks;
  if (blocks.length === 4) {
    return `Every side has a block of two. On the front, it is on the ${first!.at}.`;
  }
  if (first && second) {
    const doMeet = first.at === second.side && second.at === first.side;
    return (
      `${capital(list([first.side, second.side]))} have a block of two each. ` +
      `The blocks ${doMeet ? 'meet at their corner' : 'do not touch'}.`
    );
  }
  return 'No side has two matching stickers.';
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Where the two pieces of an F2L case are. The front and the right have the colours of the slot. */
function piecesOf(algorithm: Algorithm): string {
  const { isCornerInSlot, white, edge, edgeColor } = pairOf(algorithm);
  const looks = {
    down: 'white down, as it should be',
    up: 'white up',
    front: 'white to the front',
    right: 'white to the right',
  }[white];
  const corner = `The corner is ${isCornerInSlot ? 'in' : 'above'} its slot, with ${looks}.`;
  if (edge === 'slot') {
    return `${corner} The edge is in its slot, ${edgeColor === 'front' ? 'the right way round' : 'but the wrong way round'}.`;
  }
  return `${corner} The edge is on top at the ${edge}, with the colour of the ${edgeColor === 'front' ? 'front' : 'right side'} up.`;
}

/** How to tell a case from all others, held as its picture shows it. */
export function recognitionOf(algorithm: Algorithm): string {
  if (algorithm.set === 'F2L') return piecesOf(algorithm);
  const layer = lastLayerOf(algorithm);
  if (algorithm.set === 'PLL') return sidesOf(layer);
  return [holdingOf(algorithm), cornersBeside(layer)].filter(Boolean).join(' ');
}
