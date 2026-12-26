interface Size {
  width: number;
  height: number;
}

/** The square of a picture that becomes the profile picture, in its own pixels. */
export interface Crop {
  x: number;
  y: number;
  side: number;
}

export const MAX_ZOOM = 4;

const within = (value: number, max: number) => Math.min(Math.max(value, 0), max);

const inside = (picture: Size, { x, y, side }: Crop): Crop => ({
  x: within(x, picture.width - side),
  y: within(y, picture.height - side),
  side,
});

/** The largest square, from the middle of the picture. */
export function middleOf({ width, height }: Size): Crop {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

/** Shows more or less of the picture around the same middle. Zoom 1 is the largest square. */
export function zoomed(picture: Size, crop: Crop, zoom: number): Crop {
  const side = middleOf(picture).side / zoom;
  const shift = (crop.side - side) / 2;
  return inside(picture, { x: crop.x + shift, y: crop.y + shift, side });
}

/** Moves the picture under the square, by parts of the side of the square. */
export function moved(picture: Size, crop: Crop, right: number, down: number): Crop {
  return inside(picture, {
    ...crop,
    x: crop.x - right * crop.side,
    y: crop.y - down * crop.side,
  });
}
