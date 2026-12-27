import { BODY_COLOR, faceOnBody } from '@/shared/lib/cubeNet';

export interface StickerFaceProps {
  /** The colour of each sticker, row by row. A face without a body has nine. */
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
const LOOSE = { corner: 0, inset: 0, step: 35.34, sticker: 29.33, radius: 5.87 };

/** The shapes of a face that is 100 wide, for a picture with more than one. */
export function StickerFaceShapes({
  colors,
  body = false,
}: Pick<StickerFaceProps, 'colors' | 'body'>) {
  const inRow = Math.sqrt(colors.length);
  const { corner, inset, step, sticker, radius } = body ? faceOnBody(inRow) : LOOSE;

  return (
    <>
      {body && <rect width={100} height={100} rx={corner} fill={BODY_COLOR} />}
      {colors.map((color, index) => (
        <rect
          key={index}
          x={inset + (index % inRow) * step}
          y={inset + Math.floor(index / inRow) * step}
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
