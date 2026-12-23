import { describe, expect, it } from 'vitest';

import { DEFAULT_TIMER_SETTINGS } from '@/features/settings';

import { formatInspection, inspectionPenalty } from './inspection';

const WCA = { ...DEFAULT_TIMER_SETTINGS, inspection: '15S' } as const;
const PRACTICE = { ...DEFAULT_TIMER_SETTINGS, inspection: '17S' } as const;

describe('inspectionPenalty', () => {
  it.each([
    [0, 'NONE'],
    [15_000, 'NONE'],
    [15_001, 'PLUS_TWO'],
    [17_000, 'PLUS_TWO'],
    [17_001, 'DNF'],
  ])('after %i ms of a WCA inspection is %s', (inspected, penalty) => {
    expect(inspectionPenalty(WCA, inspected)).toBe(penalty);
  });

  it('is left to the user on request, and never given in practice', () => {
    expect(inspectionPenalty({ ...WCA, time_penalties: 'MANUAL' }, 20_000)).toBe('NONE');
    expect(inspectionPenalty(PRACTICE, 20_000)).toBe('NONE');
  });
});

describe('formatInspection', () => {
  it.each([
    [0, '15'],
    [1, '15'],
    [1_000, '14'],
    [14_999, '1'],
    [15_000, '0'],
    [15_001, '+2'],
    [17_001, 'DNF'],
  ])('after %i ms of a WCA inspection is %s', (inspected, text) => {
    expect(formatInspection(WCA, inspected)).toBe(text);
  });

  it('counts down from 17 in practice and stays at zero', () => {
    expect(formatInspection(PRACTICE, 0)).toBe('17');
    expect(formatInspection(PRACTICE, 30_000)).toBe('0');
  });

  it('has no seconds without the countdown, but still the penalty', () => {
    const settings = { ...WCA, inspection_countdown: false };

    expect(formatInspection(settings, 5_000)).toBe('Inspect');
    expect(formatInspection(settings, 16_000)).toBe('+2');
  });
});
