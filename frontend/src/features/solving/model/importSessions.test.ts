import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import type { ImportedSolve } from '../api/types';
import { resetSolvingStores, session, stubSolvingApi } from '../test/fixtures';
import { importSessions } from './importSessions';

beforeEach(() => {
  resetSolvingStores();
  setAuthState('authenticated');
});

afterEach(() => vi.unstubAllGlobals());

it('sends fewer solves at once when they have long notes', async () => {
  const api = stubSolvingApi([session('one', 'Evenings')]);
  const solves = Array.from({ length: 250 }, (_, index): ImportedSolve => ({
    duration_ms: 12_340 + index,
    penalty: 'NONE',
    scramble: null,
    note: 'x'.repeat(1_000),
    solved_at: '2026-12-26T19:21:05.000Z',
  }));

  const added = await importSessions(
    new QueryClient(),
    [{ name: 'Evenings', puzzle: 'CUBE_3', solves }],
    () => {},
  );

  expect(added).toBe(250);
  const sent = api.requests.filter(({ request }) => request === 'POST /solves/import');
  expect(sent.map(({ body }) => (body as { solves: unknown[] }).solves.length)).toEqual([200, 50]);
});

it('keeps the solves of different cubes apart, also with the same name', async () => {
  const api = stubSolvingApi([session('one', 'Evenings')]);
  const solve: ImportedSolve = {
    duration_ms: 60_000,
    penalty: 'NONE',
    scramble: 'Rw U',
    note: null,
    solved_at: '2026-12-26T19:21:05.000Z',
  };
  const sessions = [
    { name: 'Evenings', puzzle: 'CUBE_4' as const, solves: [solve] },
    { name: 'Evenings', puzzle: 'CUBE_3' as const, solves: [{ ...solve, duration_ms: 9_000 }] },
  ];

  await importSessions(new QueryClient(), sessions, () => {});

  const inSession = (puzzle: string) => {
    const id = api.sessions.find((item) => item.puzzle === puzzle)?.id;
    return api.solves.filter(({ session_id }) => session_id === id);
  };
  expect(api.sessions).toHaveLength(2);
  expect(inSession('CUBE_4').map(({ duration_ms }) => duration_ms)).toEqual([60_000]);
  expect(inSession('CUBE_3').map(({ duration_ms }) => duration_ms)).toEqual([9_000]);
});
