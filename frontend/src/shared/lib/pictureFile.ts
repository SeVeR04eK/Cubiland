/** The API and the web server take no larger ones. */
const MAX_BYTES = 1_000_000;

/** What the browser can open and the API accepts. A phone turns its own format into one. */
export const PICTURE_TYPES = 'image/jpeg,image/png,image/webp';

/** Opens a picture that the user has chosen, upright. Rejects if it is none. */
export function openPicture(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

/** Makes a file of what is drawn, without a limit to its size. */
export const encode = (canvas: HTMLCanvasElement, type: string, quality = 0.9) =>
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The canvas has no picture.'))),
      type,
      quality,
    );
  });

/** Makes a file of what is drawn, small enough to be sent. */
export async function pictureFile(canvas: HTMLCanvasElement): Promise<Blob> {
  // A browser that cannot write WebP writes PNG, which is too large for a photo.
  let picture = await encode(canvas, 'image/webp');
  for (const quality of [0.9, 0.7, 0.5]) {
    if (picture.size <= MAX_BYTES) break;
    picture = await encode(canvas, 'image/jpeg', quality);
  }
  return picture;
}
