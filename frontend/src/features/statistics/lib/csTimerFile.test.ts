import { describe, expect, it } from 'vitest';

import { session, storedSolve } from '@/features/solving/test/fixtures';

import { readCsTimerFile } from './csTimerFile';
import { bySession, toCsTimer } from './exportFiles';

const AT = 1_798_312_865;
const DATE = '2026-12-26T19:21:05.000Z';

/** A file as csTimer writes it. */
const fileOf = (sessions: unknown[][], sessionData: unknown = {}) =>
  JSON.stringify({
    ...Object.fromEntries(sessions.map((solves, index) => [`session${index + 1}`, solves])),
    properties: { sessionData: JSON.stringify(sessionData) },
  });
const solvesIn = (...records: unknown[]) => readCsTimerFile(fileOf([records]))?.sessions[0]?.solves;

describe('readCsTimerFile', () => {
  it('reads times, penalties, scrambles and dates', () => {
    expect(
      solvesIn(
        [[0, 12_345], " R U R' ", 'lucky', AT],
        [[2000, 9_870], 'F2', '', AT + 60],
        [[-1, 20_000], '', '', AT + 120],
      ),
    ).toEqual([
      {
        duration_ms: 12_345,
        step_ends_ms: null,
        penalty: 'NONE',
        scramble: "R U R'",
        note: 'lucky',
        solved_at: DATE,
      },
      {
        duration_ms: 9_870,
        step_ends_ms: null,
        penalty: 'PLUS_TWO',
        scramble: 'F2',
        note: null,
        solved_at: '2026-12-26T19:22:05.000Z',
      },
      {
        duration_ms: 20_000,
        step_ends_ms: null,
        penalty: 'DNF',
        scramble: null,
        note: null,
        solved_at: '2026-12-26T19:23:05.000Z',
      },
    ]);
  });

  it('shortens a comment without breaking an emoji', () => {
    expect(solvesIn([[0, 12_345], '', `${'a'.repeat(999)}😀`, AT])).toMatchObject([
      { note: 'a'.repeat(999) },
    ]);
  });

  it('adds what a penalty has above two seconds to the time', () => {
    expect(solvesIn([[4000, 10_000], '', '', AT])).toMatchObject([
      { duration_ms: 12_000, penalty: 'PLUS_TWO' },
    ]);
  });

  it('reads when the steps ended, which it has from the last one on', () => {
    expect(solvesIn([[0, 12_345, 8_000, 3_000], '', '', AT])).toMatchObject([
      { duration_ms: 12_345, step_ends_ms: [3_000, 8_000] },
    ]);
  });

  it('leaves out what is not a solve', () => {
    expect(
      solvesIn(
        null,
        'R U',
        [12_345],
        [[0], '', '', AT],
        [[0, 'fast'], '', '', AT],
        [[0, null], '', '', AT],
        [[0, -5], '', '', AT],
        [[0, 86_400_001], '', '', AT],
        [[0, 1_000], '', '', AT],
      ),
    ).toHaveLength(1);
  });

  it('gives solves without a date one that keeps their order, the same each time', () => {
    const text = fileOf([[[[0, 1]], [[0, 2], ''], [[0, 3], '', '', AT], [[0, 4], '', '', null]]]);
    const file = readCsTimerFile(text)!;
    expect(file.undated).toBe(3);
    expect(file.sessions[0]!.solves.map(({ solved_at }) => solved_at)).toEqual([
      '2016-12-31T00:00:01.000Z',
      '2016-12-31T00:00:02.000Z',
      DATE,
      '2026-12-26T19:21:06.000Z',
    ]);
    expect(readCsTimerFile(text)).toEqual(file);
  });

  it('never gives solves of two sessions the same made-up date', () => {
    const file = readCsTimerFile(fileOf([[[[0, 1_000]]], [[[0, 1_000]]]]))!;
    const [first, second] = file.sessions.map(({ solves }) => solves[0]!.solved_at);
    expect(first).not.toBe(second);
  });

  it('names the sessions and puts them into the order of csTimer', () => {
    const one = [[[0, 1_000], '', '', AT]];
    const file = readCsTimerFile(
      fileOf([one, one, one, [], one], {
        1: { name: 1, rank: 3 },
        2: { name: ' Evenings ', rank: 1 },
        3: { name: 'x'.repeat(60), rank: 2 },
        4: { name: 'Empty', rank: 4 },
      }),
    );
    expect(file?.sessions.map(({ id, name }) => [id, name])).toEqual([
      [2, 'Evenings'],
      [3, 'x'.repeat(50)],
      [1, 'csTimer 1'],
      [5, 'csTimer 5'],
    ]);
  });

  it('knows which cube a session is for, and which are not about whole solves', () => {
    const one = [[[0, 1_000], '', '', AT]];
    const kinds = ['333oh', '222so', '444wca', '222eg1', '4edge', 'pll', '555wca'];
    const file = readCsTimerFile(
      fileOf([one, one, ...kinds.map(() => one)], {
        1: { name: 'usual', opt: {} },
        2: { name: 'old', scr: '444wca' },
        ...Object.fromEntries(
          kinds.map((scrType, index) => [index + 3, { name: scrType, opt: { scrType } }]),
        ),
      }),
    );
    expect(file?.sessions.map(({ name, puzzle }) => [name, puzzle])).toEqual([
      ['usual', 'CUBE_3'],
      ['old', 'CUBE_4'],
      ['333oh', 'CUBE_3'],
      ['222so', 'CUBE_2'],
      ['444wca', 'CUBE_4'],
      ['222eg1', undefined],
      ['4edge', undefined],
      ['pll', undefined],
      ['555wca', undefined],
    ]);
  });

  it.each([
    ['end after the solve', [13_000, 3_000]],
    ['do not follow each other', [3_000, 8_000]],
    ['are too many', Array.from({ length: 10 }, () => 1_000)],
    ['are no numbers', ['late']],
  ])('leaves out steps that %s', (_what, ends) => {
    expect(solvesIn([[0, 12_345, ...ends], '', '', AT])).toMatchObject([
      { duration_ms: 12_345, step_ends_ms: null },
    ]);
  });

  it('reads the files of old versions, which have texts inside the text', () => {
    const file = readCsTimerFile(
      `\uFEFF${JSON.stringify({
        session1: JSON.stringify([[[0, 1_000], 'R', '', AT]]),
        properties: JSON.stringify({ sessionData: { 1: { name: 'Old' } } }),
      })}`,
    );
    expect(file?.sessions).toMatchObject([{ name: 'Old', solves: [{ duration_ms: 1_000 }] }]);
  });

  it('reads what Cubiland exports for csTimer', () => {
    const solves = [
      storedSolve('1', 'one', {
        step_ends_ms: [2_000, 9_000],
        penalty: 'PLUS_TWO',
        note: 'Easy cross',
        reconstruction: "R U' R'",
        solved_at: '2026-12-26T19:21:05.900Z',
      }),
    ];
    const text = toCsTimer(bySession(solves, [session('one', 'Evenings')]));
    expect(readCsTimerFile(text)?.sessions).toEqual([
      {
        id: 1,
        name: 'Evenings',
        puzzle: 'CUBE_3',
        solves: [
          {
            duration_ms: 12_340,
            step_ends_ms: [2_000, 9_000],
            penalty: 'PLUS_TWO',
            scramble: "R U R'",
            note: "Easy cross\n\nR U' R'",
            solved_at: DATE,
          },
        ],
      },
    ]);
  });

  it.each([
    ['', 'nothing'],
    ['Session,Number,Time (s)', 'a table'],
    ['[1, 2]', 'a list'],
    ['{"properties": {}}', 'an object without sessions'],
    ['null', 'null'],
  ])('does not take "%s", %s', (text) => expect(readCsTimerFile(text)).toBeNull());
});
