import { describe, expect, it } from 'vitest';

import { avatarColors } from './avatarColors';

describe('avatarColors', () => {
  it('gives the sample user of the design the face that is drawn there', () => {
    const [white, orange, blue, yellow, red] = [
      '#ffffff',
      '#ff7f1f',
      '#237af8',
      '#ffd21f',
      '#e3342b',
    ];

    expect(avatarColors('Yiheng')).toEqual([
      ...[white, white, orange],
      ...[blue, blue, yellow],
      ...[red, white, white],
    ]);
  });

  it('is the same for the same name and another one for another name', () => {
    expect(avatarColors('Ola')).toEqual(avatarColors('Ola'));
    expect(avatarColors('Ola')).not.toEqual(avatarColors('Ole'));
  });

  it.each(['', '李', '🧊 cube'])('has nine colours for the name "%s"', (name) => {
    expect(avatarColors(name)).toHaveLength(9);
  });
});
