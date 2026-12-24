import { StickerFace } from '../StickerFace/StickerFace';
import { avatarColors } from './avatarColors';

export interface AvatarProps {
  name: string;
  size: number;
  className?: string;
}

/**
 * The picture of a user: a cube face made from their name, so a new name turns
 * it into a new face. The name always stands beside it, so it is decoration.
 */
export function Avatar({ name, size, className }: AvatarProps) {
  return <StickerFace body colors={avatarColors(name)} size={size} className={className} />;
}
