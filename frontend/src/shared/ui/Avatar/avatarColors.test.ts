import { describe, expect, it } from 'vitest';

import { STICKER_COLORS } from '../stickerColors';
import { avatarColors } from './avatarColors';

describe('avatarColors', () => {
  it('gives the sample user of the design the face that is drawn there', () => {
    const face = [...'WWOBBYRWW'].map((letter) => STICKER_COLORS[letter as 'W']);

    expect(avatarColors('Yiheng')).toEqual(face);
  });

  it('is the same for the same name and another one for another name', () => {
    expect(avatarColors('Ola')).toEqual(avatarColors('Ola'));
    expect(avatarColors('Ola')).not.toEqual(avatarColors('Ole'));
  });

  it.each(['', '李', '🧊 cube'])('has nine colours for the name "%s"', (name) => {
    expect(avatarColors(name)).toHaveLength(9);
  });
});
