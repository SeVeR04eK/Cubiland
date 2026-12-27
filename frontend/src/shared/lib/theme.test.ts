import { afterEach, describe, expect, it, vi } from 'vitest';

import { followTheme, setTheme, tryTheme, type Theme, useTheme } from './theme';

/** A device that can change between light and dark. */
function stubDevice(isDark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: isDark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return {
    listeners,
    turn(dark: boolean) {
      query.matches = dark;
      listeners.forEach((listener) => listener());
    },
  };
}

describe('followTheme', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    useTheme.setState({ theme: 'DEVICE', trying: undefined });
  });

  it('is that of the device until the user chooses one', () => {
    const device = stubDevice(true);
    const root = document.createElement('html');
    const stop = followTheme(root);
    expect(root.dataset.theme).toBe('dark');

    device.turn(false);
    expect(root.dataset.theme).toBe('light');

    setTheme('DARK');
    expect(root.dataset.theme).toBe('dark');

    device.turn(true);
    setTheme('LIGHT');
    expect(root.dataset.theme).toBe('light');

    stop();
    setTheme('DARK');
    expect(root.dataset.theme).toBe('light');
    expect(device.listeners.size).toBe(0);
  });

  it('shows what is tried on, and remembers only what is in use', () => {
    const root = document.createElement('html');
    const stop = followTheme(root);

    setTheme('LIGHT');
    tryTheme('DARK');
    expect(root.dataset.theme).toBe('dark');
    const stored = JSON.parse(localStorage.getItem('cubiland-theme')!) as {
      state: { theme: Theme };
    };
    expect(stored.state).toEqual({ theme: 'LIGHT' });

    tryTheme();
    expect(root.dataset.theme).toBe('light');
    stop();
  });

  it('is light where the browser cannot tell', () => {
    vi.stubGlobal('matchMedia', undefined);
    const root = document.createElement('html');
    followTheme(root)();
    expect(root.dataset.theme).toBe('light');
  });
});
