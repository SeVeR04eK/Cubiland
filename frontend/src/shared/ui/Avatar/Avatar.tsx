import { useState } from 'react';

import { cx } from '@/shared/lib/cx';

import { StickerFace } from '../StickerFace/StickerFace';
import styles from './Avatar.module.css';
import { avatarColors } from './avatarColors';

export interface AvatarProps {
  name: string;
  /** Where the user's own picture is, if they have one. */
  picture?: string;
  size: number;
  className?: string;
}

/**
 * The picture of a user. Without one of their own, it is a cube face made from
 * their name, so a new name turns it into a new face. The name always stands
 * beside it, so it is decoration.
 */
export function Avatar({ name, picture, size, className }: AvatarProps) {
  const [broken, setBroken] = useState<string>();
  if (picture && picture !== broken) {
    return (
      <img
        src={picture}
        alt=""
        width={size}
        height={size}
        className={cx(styles.picture, className)}
        onError={() => setBroken(picture)}
      />
    );
  }
  return <StickerFace body colors={avatarColors(name)} size={size} className={className} />;
}
