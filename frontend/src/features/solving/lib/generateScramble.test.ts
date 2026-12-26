import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { generateScramble } from './generateScramble';
import { SCRAMBLE_TIMEOUT_MS } from './inTime';

// jsdom has no web workers, so the generator itself is checked in a browser.
const { randomScrambleForEvent } = vi.hoisted(() => ({ randomScrambleForEvent: vi.fn() }));
vi.mock('cubing/scramble', () => ({ randomScrambleForEvent }));

describe('generateScramble', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    randomScrambleForEvent.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns a 3×3×3 scramble as text', async () => {
    randomScrambleForEvent.mockResolvedValue({ toString: () => "R U2 F'" });

    await expect(generateScramble()).resolves.toBe("R U2 F'");
    expect(randomScrambleForEvent).toHaveBeenCalledExactlyOnceWith('333');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects when the generator fails', async () => {
    randomScrambleForEvent.mockRejectedValue(new Error('No worker'));

    await expect(generateScramble()).rejects.toThrow('No worker');
  });

  it('gives up on a generator that never answers', async () => {
    randomScrambleForEvent.mockReturnValue(new Promise(() => {}));

    const scramble = expect(generateScramble()).rejects.toThrow('did not answer in time');
    await vi.advanceTimersByTimeAsync(SCRAMBLE_TIMEOUT_MS);
    await scramble;
  });
});
