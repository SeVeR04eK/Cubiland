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

  const added = await importSessions(new QueryClient(), [{ name: 'Evenings', solves }], () => {});

  expect(added).toBe(250);
  const sent = api.requests.filter(({ request }) => request === 'POST /solves/import');
  expect(sent.map(({ body }) => (body as { solves: unknown[] }).solves.length)).toEqual([200, 50]);
});
