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

  it.each([
    ['CUBE_2', '222'],
    ['CUBE_3', '333'],
    ['CUBE_4', '444'],
  ] as const)('returns a scramble for the %s as text', async (puzzle, event) => {
    randomScrambleForEvent.mockResolvedValue({ toString: () => "R U2 F'" });

    await expect(generateScramble(puzzle)).resolves.toBe("R U2 F'");
    expect(randomScrambleForEvent).toHaveBeenCalledExactlyOnceWith(event);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects when the generator fails', async () => {
    randomScrambleForEvent.mockRejectedValue(new Error('No worker'));

    await expect(generateScramble('CUBE_3')).rejects.toThrow('No worker');
  });

  it('gives up on a generator that never answers', async () => {
    randomScrambleForEvent.mockReturnValue(new Promise(() => {}));

    const scramble = expect(generateScramble('CUBE_3')).rejects.toThrow('did not answer in time');
    await vi.advanceTimersByTimeAsync(SCRAMBLE_TIMEOUT_MS);
    await scramble;
  });

  it('gives the 4×4×4 more time, because its first scramble takes long', async () => {
    let finish: (scramble: string) => void = () => {};
    randomScrambleForEvent.mockReturnValue(new Promise<string>((resolve) => (finish = resolve)));

    const scramble = generateScramble('CUBE_4');
    await vi.advanceTimersByTimeAsync(2 * SCRAMBLE_TIMEOUT_MS);
    finish('Rw U');

    await expect(scramble).resolves.toBe('Rw U');
  });
});
