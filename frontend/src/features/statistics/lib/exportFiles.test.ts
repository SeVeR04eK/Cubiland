import { describe, expect, it } from 'vitest';

import type { Solve } from '@/features/solving';
import { session, storedSolve } from '@/features/solving/test/fixtures';

import { bySession, toCsTimer, toCsv } from './exportFiles';

const solve = (id: string, changes: Partial<Solve> = {}, sessionId = 'one') =>
  storedSolve(id, sessionId, changes);

describe('bySession', () => {
  it('puts the oldest session first and leaves empty ones out', () => {
    const sessions = [
      { ...session('new', 'New'), created_at: '2026-12-03T10:00:00Z' },
      { ...session('empty', 'Empty'), created_at: '2026-12-02T10:00:00Z' },
      { ...session('old', 'Old'), created_at: '2026-12-01T10:00:00Z' },
    ];
    const solves = [solve('1', {}, 'new'), solve('2', {}, 'old'), solve('3', {}, 'new')];
    expect(
      bySession(solves, sessions).map(({ name, solves }) => [name, solves.map(({ id }) => id)]),
    ).toEqual([
      ['Old', ['2']],
      ['New', ['1', '3']],
    ]);
  });
});

describe('toCsv', () => {
  const rows = (name: string, solves: Solve[]) =>
    toCsv([{ name, puzzle: 'CUBE_3', solves }])
      .slice(1)
      .split('\r\n')
      .slice(0, -1);

  it('has a line for each solve, with the time before and after the penalty', () => {
    const solved_at = new Date(2026, 11, 26, 19, 21, 5).toISOString();
    expect(
      rows('Evenings', [
        solve('1', { duration_ms: 12_349, step_ends_ms: [2_100, 9_000], solved_at }),
        solve('2', {
          duration_ms: 9_000,
          penalty: 'PLUS_TWO',
          solved_at,
          note: 'Slow, but\nclean',
        }),
        solve('3', { duration_ms: 65_020, penalty: 'DNF', scramble: null, solved_at }),
      ]),
    ).toEqual([
      'Session,Cube,Number,Time (s),Penalty,Result (s),Steps (s),Scramble,Date,Note,Solution',
      "Evenings,3×3×3,1,12.349,,12.349,2.100 + 6.900 + 3.349,R U R',2026-12-26 19:21:05,,",
      `Evenings,3×3×3,2,9.000,+2,11.000,,R U R',2026-12-26 19:21:05,"Slow, but\nclean",`,
      'Evenings,3×3×3,3,65.020,DNF,,,,2026-12-26 19:21:05,,',
    ]);
  });

  it('begins with the mark for UTF-8', () => expect(toCsv([])).toMatch(/^\uFEFFSession,/));

  it.each([
    ['Slow, but "clean"', '"Slow, but ""clean"""'],
    ['=1+1', "'=1+1"],
    ['@home, late', '"\'@home, late"'],
    ['Вечер', 'Вечер'],
  ])('writes the session %s as %s', (name, written) => {
    expect(rows(name, [solve('1')])[1]?.startsWith(`${written},3×3×3,1,`)).toBe(true);
  });
});

describe('toCsTimer', () => {
  it('is a file as csTimer writes it', () => {
    const at = { solved_at: '2026-12-26T19:21:05.900Z' };
    const file = toCsTimer([
      {
        name: 'Evenings',
        puzzle: 'CUBE_3',
        solves: [
          solve('1', { duration_ms: 12_349, step_ends_ms: [2_100, 9_000], ...at }),
          solve('2', { duration_ms: 9_000, penalty: 'PLUS_TWO', ...at }),
        ],
      },
      {
        name: 'Slow',
        puzzle: 'CUBE_4',
        solves: [solve('3', { penalty: 'DNF', scramble: null, ...at })],
      },
    ]);

    // How csTimer and others know that it is one.
    expect(file).toMatch(/^\{"session1"/);
    const { properties, ...sessions } = JSON.parse(file);
    expect(sessions).toEqual({
      session1: [
        [[0, 12_349, 9_000, 2_100], "R U R'", '', 1_798_312_865],
        [[2_000, 9_000], "R U R'", '', 1_798_312_865],
      ],
      session2: [[[-1, 12_340], '', '', 1_798_312_865]],
    });
    expect(properties).toMatchObject({ session: 1, sessionN: 2 });
    expect(JSON.parse(properties.sessionData)).toEqual({
      1: { name: 'Evenings', opt: {}, rank: 1 },
      2: { name: 'Slow', opt: { scrType: '444wca' }, rank: 2 },
    });
  });
});
