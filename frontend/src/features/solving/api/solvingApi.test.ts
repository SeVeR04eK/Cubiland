import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';

import { fetchAllSolves, importSolves } from './solvingApi';

const SOLVE = {
  duration_ms: 12_340,
  penalty: 'NONE' as const,
  scramble: null,
  note: null,
  solved_at: '2026-12-26T19:21:05.000Z',
};

describe('requests in many parts', () => {
  const fetch = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetch.mockReset());
    setAuthState('authenticated');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('waits when the API has had too many requests', async () => {
    fetch
      .mockResolvedValueOnce(jsonResponse(429))
      .mockResolvedValueOnce(jsonResponse(429))
      .mockResolvedValueOnce(jsonResponse(200, { added: 1 }));
    const added = importSolves('one', [SOLVE]);

    await vi.advanceTimersByTimeAsync(14_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(16_000);

    await expect(added).resolves.toBe(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('gives up after more than a minute', async () => {
    fetch.mockImplementation(async () => jsonResponse(429));
    const solves = fetchAllSolves(null).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(75_000);
    expect(await solves).toMatchObject({ status: 429 });
  });

  it('does not wait after another failure', async () => {
    fetch.mockImplementation(async () => jsonResponse(500));
    await expect(importSolves('one', [SOLVE])).rejects.toMatchObject({ status: 500 });
  });
});
