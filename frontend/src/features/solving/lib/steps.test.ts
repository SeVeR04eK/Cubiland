import { describe, expect, it } from 'vitest';

import { stepNames, stepTimes } from './steps';

describe('the steps of a solve', () => {
  it('takes the last step from the time of the solve', () => {
    const solve = { duration_ms: 12_340, step_ends_ms: [2_100, 9_000, 9_000] };

    expect(stepTimes(solve)).toEqual([2_100, 6_900, 0, 3_340]);
  });

  it('has none when only the solve was timed', () => {
    expect(stepTimes({ duration_ms: 12_340, step_ends_ms: null })).toEqual([]);
    expect(stepTimes({ duration_ms: 12_340 })).toEqual([]);
  });

  it('names the steps of CFOP and numbers any others', () => {
    expect(stepNames(3)).toEqual(['Cross', 'F2L', 'Last layer']);
    expect(stepNames(4)).toEqual(['Cross', 'F2L', 'OLL', 'PLL']);
    expect(stepNames(2)).toEqual(['Step 1', 'Step 2']);
  });
});
