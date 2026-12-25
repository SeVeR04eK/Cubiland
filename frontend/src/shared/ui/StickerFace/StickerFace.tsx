export interface StickerFaceProps {
  /** The colour of each of the nine stickers, row by row. */
  colors: readonly string[];
  size: number;
  /** Draws the black body of the cube behind the stickers. */
  body?: boolean;
  /** What the face shows. Without it, the face is hidden from assistive technology. */
  label?: string;
  className?: string;
}

/*
 * The proportions of the design, on a face that is 100 wide. Nine loose stickers
 * fill the whole width; on a body they leave a margin around them.
 */
const LOOSE = { inset: 0, step: 35.34, sticker: 29.33, radius: 5.87 };
const ON_BODY = { inset: 5, step: 31.67, sticker: 26.67, radius: 5.34 };

/** The shapes of a face that is 100 wide, for a picture with more than one. */
export function StickerFaceShapes({
  colors,
  body = false,
}: Pick<StickerFaceProps, 'colors' | 'body'>) {
  const { inset, step, sticker, radius } = body ? ON_BODY : LOOSE;

  return (
    <>
      {body && <rect width={100} height={100} rx={14} fill="#0b0c0e" />}
      {colors.map((color, index) => (
        <rect
          key={index}
          x={inset + (index % 3) * step}
          y={inset + Math.floor(index / 3) * step}
          width={sticker}
          height={sticker}
          rx={radius}
          style={{ fill: color }}
        />
      ))}
    </>
  );
}

/** One face of a cube, seen from the front. */
export function StickerFace({ colors, size, body, label, className }: StickerFaceProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      style={{ flex: 'none' }}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <StickerFaceShapes colors={colors} body={body} />
    </svg>
  );
}
