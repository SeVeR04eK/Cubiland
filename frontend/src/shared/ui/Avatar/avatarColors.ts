/** Always those of the first sticker set: a picture looks the same to everyone. */
const COLORS = ['#ffffff', '#ffd21f', '#15a85b', '#237af8', '#e3342b', '#ff7f1f'];
/** Any number works. This one gives the design's sample user the face drawn there. */
const SEED = 12067169;

/** Nine sticker colours that are always the same for the same name. */
export function avatarColors(name: string): string[] {
  let hash = SEED;
  for (const character of name) {
    hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619) >>> 0;
  }
  return Array.from({ length: 9 }, () => {
    hash = (Math.imul(hash ^ (hash >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    return COLORS[(hash >>> 8) % COLORS.length] as string;
  });
}
