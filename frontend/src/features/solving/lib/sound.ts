let context: AudioContext | undefined;

/**
 * Browsers allow sound only after a key, click or touch. Call it while handling
 * one. Opening the sound device can block the page for more than a tenth of a
 * second, so it waits until the page has shown what the user did.
 */
export function prepareSound(): void {
  setTimeout(() => {
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') void context.resume().catch(() => {});
    } catch {
      // Without sound the alerts can still be read.
    }
  }, 50);
}

/** Plays this many short beeps. Silent unless prepareSound() was called before. */
export function beep(count: number): void {
  if (!context) return;
  for (let index = 0; index < count; index++) {
    const start = context.currentTime + index * 0.2;
    const end = start + 0.12;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 880;
    // Fades out, because a tone that is cut off clicks.
    volume.gain.setValueAtTime(0.25, start);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(end);
  }
}
