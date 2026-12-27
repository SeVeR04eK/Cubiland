import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { followInstallOffer, useInstall } from './installApp';

/** What a browser sends to a page that can be installed. */
function offer() {
  const prompt = vi.fn(() => Promise.resolve());
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  act(() => void window.dispatchEvent(event));
  return { event, prompt };
}

describe('useInstall', () => {
  followInstallOffer();

  afterEach(() => {
    act(() => void window.dispatchEvent(new Event('appinstalled')));
    Reflect.deleteProperty(navigator, 'standalone');
  });

  it('asks when the user wants it, instead of when the browser does', () => {
    const { result } = renderHook(() => useInstall());
    expect(result.current).toBeNull();

    const { event, prompt } = offer();
    expect(event.defaultPrevented).toBe(true);
    expect(prompt).not.toHaveBeenCalled();

    act(() => (result.current as { ask: () => void }).ask());
    expect(prompt).toHaveBeenCalledOnce();
    // The browser accepts its offer only once.
    expect(result.current).toBeNull();
  });

  it('has nothing to offer once the app is installed', () => {
    const { result } = renderHook(() => useInstall());
    offer();
    expect(result.current).not.toBeNull();

    act(() => void window.dispatchEvent(new Event('appinstalled')));

    expect(result.current).toBeNull();
  });

  it.each([
    [false, 'byHand'],
    [true, null],
  ])('knows an iPhone, and the installed app on it: %s', (standalone, expected) => {
    Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true });

    expect(renderHook(() => useInstall()).result.current).toBe(expected);
  });
});
