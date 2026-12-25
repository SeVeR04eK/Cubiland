import { describe, expect, it } from 'vitest';

import { sampleSolves } from './sampleAccount';

describe('sampleSolves', () => {
  const solves = sampleSolves(new Date(2026, 11, 22, 9));

  it('ends today, however old the page is', () => {
    const day = (iso: string) => new Date(iso).toDateString();

    expect(day(solves[0]!.first_solved_at)).toBe('Wed Dec 02 2026');
    expect(day(solves.at(-1)!.first_solved_at)).toBe('Tue Dec 22 2026');
  });

  it('keeps what the page says about it', () => {
    const averages = solves.flatMap(({ ao12 }) => ao12?.time_ms ?? []);

    expect(solves).toHaveLength(64);
    expect(solves.filter(({ mean_ms }) => mean_ms === null)).toHaveLength(2);
    expect(averages).toHaveLength(64 - 11);
    expect(averages.at(-1)).toBe(67_255);
    // The page says that the lines go from 3 to 50 solves.
    expect(solves.at(-1)!.ao50).not.toBeNull();
    expect(solves.at(-1)!.ao100).toBeNull();
    // 17 seconds faster, from an average of 1:24.
    expect(Math.floor(averages[0]! / 1000)).toBe(84);
    expect(Math.round((averages[0]! - averages.at(-1)!) / 1000)).toBe(17);
  });
});
