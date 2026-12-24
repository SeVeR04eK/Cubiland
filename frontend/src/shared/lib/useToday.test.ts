import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useToday } from './useToday';

describe('useToday', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 23, 59) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('changes at every midnight while the page is open', () => {
    const { result, unmount } = renderHook(() => useToday());
    expect(result.current).toBe('Thu Dec 24 2026');

    act(() => vi.advanceTimersByTime(2 * 60_000));
    expect(result.current).toBe('Fri Dec 25 2026');

    act(() => vi.advanceTimersByTime(24 * 60 * 60_000));
    expect(result.current).toBe('Sat Dec 26 2026');

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('looks at the date again when the page is shown after the computer slept', () => {
    const { result } = renderHook(() => useToday());

    vi.setSystemTime(new Date(2026, 11, 26, 9));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));

    expect(result.current).toBe('Sat Dec 26 2026');
  });
});
