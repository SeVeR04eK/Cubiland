import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import type { VideoPart } from '../api/types';
import { clock, indexAt, moveAt, poseAt, videoFrom } from './video';

const CUBE = { state: cubeStateFromMoves('F') };
const guide = { cube: CUBE, isResult: false };

const text = (length: number) => ({ type: 'paragraph' as const, text: 'x'.repeat(length) });
const moves = (notation: string, description = 'Do it.') => ({
  type: 'moves' as const,
  notation,
  description,
});
const part = (title: string, ...scenes: VideoPart['scenes']): VideoPart => ({ title, scenes });

describe('videoFrom', () => {
  it('gives every caption the time that it takes to read it', () => {
    const { scenes, marks, duration } = videoFrom(
      [part('Start', text(150), text(5)), part('Next', text(75))],
      guide,
    );

    expect(scenes.map(({ start, end }) => [start, end])).toEqual([
      [0, 10_000],
      [10_000, 12_000],
      [12_000, 17_000],
    ]);
    expect(marks).toEqual([
      { title: 'Start', start: 0, end: 12_000 },
      { title: 'Next', start: 12_000, end: 17_000 },
    ]);
    expect(duration).toBe(17_000);
  });

  it('turns the cube once the caption is read', () => {
    const { scenes, duration } = videoFrom([part('Start', moves('R U2'))], guide);
    const [first, second] = scenes[0]!.moves;

    expect(first).toMatchObject({ move: 'R', start: 2000, state: SOLVED_CUBE });
    expect(second).toMatchObject({ move: 'U2', state: cubeStateFromMoves('R') });
    expect(second!.start).toBeGreaterThan(first!.end);
    // A half turn takes longer, and the result is to be seen for a moment.
    expect(second!.end - second!.start).toBeGreaterThan(first!.end - first!.start);
    expect(duration).toBeGreaterThan(second!.end);
    expect(scenes[0]!.rest).toEqual({ state: cubeStateFromMoves('R U2') });
  });

  it('shows the cube that a text is about', () => {
    const end = cubeStateFromMoves('B');
    const { scenes } = videoFrom(
      [
        part('Start', text(5)),
        part('Moves', text(5), moves('R'), text(5), moves('U')),
        part('End', text(5)),
      ],
      { ...guide, end },
    );

    expect(scenes.map(({ rest }) => rest)).toEqual([
      // Nothing turns in this part, so it is the cube of the lesson.
      CUBE,
      { state: cubeStateFromMoves("R'", end) },
      { state: end },
      { state: cubeStateFromMoves("U'", end) },
      { state: end },
      { state: end },
    ]);
  });

  it('shows a picture in place of the cube', () => {
    const picture = { type: 'image' as const, src: '/a.svg', alt: 'A daisy', caption: null };
    const { scenes } = videoFrom([part('Start', picture)], guide);

    expect(scenes[0]).toMatchObject({ caption: '', picture: { src: '/a.svg', alt: 'A daisy' } });
  });

  it('names the moves when there is only one part', () => {
    const { marks, duration } = videoFrom([part('Start', text(5), moves("R U'"))], guide);

    expect(marks.map(({ title }) => title)).toEqual(['R', "U'"]);
    expect(marks[0]).toMatchObject({ start: 0, end: marks[1]!.start });
    expect(marks[1]!.end).toBe(duration);
  });
});

describe('poseAt', () => {
  const { scenes, duration } = videoFrom([part('Start', moves('R U'))], guide);
  const scene = scenes[0]!;
  const { start, end } = scene.moves[0]!;

  it('waits for the caption, turns, and rests at the end', () => {
    expect(poseAt(scene, 0)).toEqual({ state: SOLVED_CUBE, move: 'R', progress: 0 });
    expect(poseAt(scene, (start + end) / 2)).toMatchObject({ move: 'R', progress: 0.5 });
    expect(poseAt(scene, end)).toMatchObject({ move: 'U', progress: 0 });
    expect(poseAt(scene, duration)).toEqual({ state: cubeStateFromMoves('R U') });
    expect([0, end, duration].map((time) => moveAt(scene, time))).toEqual([0, 1, -1]);
  });

  it('shows a move without turning for those who want less motion', () => {
    const during = [0.2, 0.8].map((share) => poseAt(scene, start + (end - start) * share, true));

    expect(during[0]).toEqual(during[1]);
    expect(during[0]!.progress).toBeGreaterThan(0);
  });
});

it('finds the span of a moment, also at the very end', () => {
  const spans = [
    { start: 0, end: 10 },
    { start: 10, end: 20 },
  ];
  expect([0, 9, 10, 20].map((time) => indexAt(spans, time))).toEqual([0, 0, 1, 1]);
});

it.each([
  [0, '0:00'],
  [65_900, '1:05'],
  [600_000, '10:00'],
])('writes %i ms as %s', (time, written) => expect(clock(time)).toBe(written));
