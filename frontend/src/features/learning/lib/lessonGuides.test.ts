import { describe, expect, it } from 'vitest';

import {
  ADVANCED_F2L_LESSON_IDS,
  CFOP_LESSON_IDS,
  FINGER_TRICKS_LESSON_IDS,
  FULL_CFOP_LESSON_IDS,
  LESSON_IDS,
} from './lessonCubes';
import { lessonGuide } from './lessonGuides';
import { passagesOf } from './moves';

/** The cube on which the reader sees this passage of the lesson. */
function shownFor(lessonId: string, notation: string) {
  const [moves] = passagesOf([{ type: 'moves', notation, description: '' }], lessonGuide(lessonId));
  return moves![0]!.state;
}
/** The places of the yellow stickers on top, row by row. */
const yellowIn = (face: string) =>
  [...face].flatMap((sticker, place) => (sticker === 'Y' ? [place] : []));

// The moves and the descriptions are those of the lessons in backend/content/courses.
describe('lessonGuide', () => {
  it('shows the cases that the beginner course describes', () => {
    // A line from left to right.
    expect(shownFor(LESSON_IDS.yellowCross, "F R U R' U' F'").U).toBe('XXXYYYXXX');
    // One yellow corner, at the front left.
    expect(yellowIn(shownFor(LESSON_IDS.yellowFace, "R U R' U R U2 R'").U)).toEqual([
      1, 3, 4, 5, 6, 7,
    ]);
    // A pair at the back.
    const corners = shownFor(LESSON_IDS.cornerPlacement, "R' F R' B2 R F' R' B2 R2");
    expect(corners.B.slice(0, 3)).toBe('OXO');
    // A finished side at the back, and the front edge belongs to the right.
    const edges = shownFor(LESSON_IDS.edgePlacement, "R U' R U R U R U' R' U' R2");
    expect(edges.B).toBe('B'.repeat(9));
    expect(edges.F.slice(0, 3)).toBe('GOG');
  });

  it.each([
    ['The pair, white to the front', "U R U' R'", { U: 'XXXXYGXXG', F: 'XXWGGXGGX' }],
    ['The pair, white to the right', "U' F' U F", { U: 'XXXXYXXOO', R: 'WXXXOOXOO' }],
    ['Apart, white to the right', "R U R'", { U: 'XGXXYXXXO', R: 'WXXXOOXOO' }],
    ['Apart, white to the front', "F' U' F", { U: 'XXXOYXXXG', F: 'XXWGGXGGX' }],
  ])('shows a ready pair as the CFOP course describes it: %s', (_, notation, faces) => {
    expect(shownFor(CFOP_LESSON_IDS.readyPairs, notation)).toMatchObject(faces);
  });

  it.each([
    ['a line from left to right', "F R U R' U' F'", 'XXXYYYXXX'],
    ['an angle at the front and on the right', "f R U R' U' f'", 'XXXXYYXYX'],
    ['a dot', "F R U R' U' F' f R U R' U' f'", 'XXXXYXXXX'],
  ])('shows %s before the yellow cross', (_, notation, top) => {
    expect(shownFor(CFOP_LESSON_IDS.yellowCross, notation).U).toBe(top);
  });

  it.each([
    ['at the front left', "R U R' U R U2 R'", [6]],
    ['at the back right', "R U2 R' U' R U' R'", [2]],
    ['at the front', "R2 D' R U2 R' D R U2 R", [6, 8]],
    ['on the right', "r U R' U' r' F R F'", [2, 8]],
    ['at the back right and the front left', "F' r U R' U' r' F R", [2, 6]],
    ['nowhere', "R U2 R' U' R U R' U' R U' R'", []],
    ['nowhere', "R U2 R2 U' R2 U' R2 U2 R", []],
  ])('shows the yellow corners %s', (_, notation, corners) => {
    const cross = [1, 3, 4, 5, 7];
    expect(yellowIn(shownFor(CFOP_LESSON_IDS.yellowFace, notation).U)).toEqual(
      [...cross, ...corners].toSorted((a, b) => a - b),
    );
  });

  it('shows only the yellow stickers of an OLL case, and all of a PLL case', () => {
    const oll = shownFor(FULL_CFOP_LESSON_IDS.tAndC, "R U R' U' R' F R F'");
    expect(oll).toMatchObject({ U: 'XXYYYYXXY', F: 'YYXGGGGGG', B: 'XYYBBBBBB' });

    const pll = shownFor(FULL_CFOP_LESSON_IDS.tAndJ, "R U R' U' R' F R2 U' R' U' R U R' F'");
    expect(pll).toMatchObject({ U: 'YYYYYYYYY', F: 'GGOGGGGGG', L: 'RORRRRRRR' });
  });

  it.each([
    ['all edges yellow, the slot to the front', "U R U' R'", 'XYXYYGXYG', ['Y', 'X']],
    ['the front edge not yellow, the slot to the right', "R' F R F'", 'XYXYYGXXG', ['X', 'Y']],
  ])('shows %s before the last pair', (_, notation, top, slot) => {
    const { U, F, R } = shownFor(ADVANCED_F2L_LESSON_IDS.crossForFree, notation);
    expect([F[5], R[3]]).toEqual(slot);
    expect(U).toBe(top);
  });

  it('leaves two slots empty where a lesson is about them', () => {
    const { F, R } = shownFor(ADVANCED_F2L_LESSON_IDS.keyhole, "D' L' U L D");
    // Only the edge of the pair is home.
    expect(F).toBe('XXGXGGXGX');
    expect(R).toBe('WXXOOXXOX');
  });

  it('says something about every lesson of the courses', () => {
    const courses = [
      LESSON_IDS,
      CFOP_LESSON_IDS,
      FULL_CFOP_LESSON_IDS,
      ADVANCED_F2L_LESSON_IDS,
      FINGER_TRICKS_LESSON_IDS,
    ];
    for (const id of courses.flatMap((ids) => Object.values(ids))) {
      expect(lessonGuide(id).outcome, id).toBeTruthy();
    }
  });

  it('gives a lesson that it does not know a plain cube', () => {
    expect(lessonGuide('unknown').isResult).toBe(false);
  });
});
