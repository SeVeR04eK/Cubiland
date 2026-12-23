import { describe, expect, it } from 'vitest';

import type { Penalty } from '../api/types';
import { formatMeasured, formatResult, formatTime } from './formatTime';

const solve = (duration_ms: number, penalty: Penalty = 'NONE') => ({
  id: 'solve-1',
  session_id: null,
  duration_ms,
  penalty,
  scramble: null,
  solved_at: '2026-12-22T10:00:00Z',
});

describe('formatTime', () => {
  it.each([
    [0, '0.00'],
    [9_876, '9.87'],
    [48_619, '48.61'],
    [59_999, '59.99'],
    [62_450, '1:02.45'],
    [3_723_040, '1:02:03.04'],
    [86_400_000, '24:00:00.00'],
  ])('cuts %i ms off at hundredths', (ms, text) => {
    expect(formatTime(ms)).toBe(text);
  });

  it('shows tenths while the timer runs', () => {
    expect(formatTime(18_499, 1)).toBe('18.4');
    expect(formatTime(60_050, 1)).toBe('1:00.0');
  });

  it.each([0, 7, 1_005, 4_350, 8_290, 9_999, 65_430])('never rounds %i ms up', (ms) => {
    const [seconds, fraction] = formatTime(ms % 60_000).split('.');
    expect(Number(seconds) * 1000 + Number(fraction) * 10).toBe(
      Math.floor((ms % 60_000) / 10) * 10,
    );
  });
});

describe('formatResult', () => {
  it('applies the penalty to the shown time only', () => {
    expect(formatResult(solve(58_500))).toBe('58.50');
    expect(formatResult(solve(58_500, 'PLUS_TWO'))).toBe('1:00.50+');
    expect(formatResult(solve(58_500, 'DNF'))).toBe('DNF');
  });
});

describe('formatMeasured', () => {
  it('gives the measured time without the penalty', () => {
    expect(formatMeasured(solve(48_610, 'PLUS_TWO'))).toBe('48.61 s');
    expect(formatMeasured(solve(62_450))).toBe('1:02.45');
  });

  it.each([
    [0, '1:02', '1:04+', '1:02'],
    [3, '1:02.459', '1:04.459+', '1:02.459'],
  ] as const)('shows %i digits after the point on request', (decimals, time, result, measured) => {
    expect(formatTime(62_459, decimals)).toBe(time);
    expect(formatResult(solve(62_459, 'PLUS_TWO'), decimals)).toBe(result);
    expect(formatMeasured(solve(62_459), decimals)).toBe(measured);
  });

  it('cuts whole seconds off as well', () => {
    expect(formatTime(9_999, 0)).toBe('9');
    expect(formatMeasured(solve(9_999), 0)).toBe('9 s');
  });
});
