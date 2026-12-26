import { vi } from 'vitest';

/**
 * jsdom neither opens nor draws pictures. A file with the text "picture" is one
 * of 300 by 100 pixels, and what is drawn becomes a file of the given type.
 */
export function stubPictures() {
  const drawImage = vi.fn();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async (file: File) => {
      if ((await file.text()) !== 'picture') throw new DOMException('', 'InvalidStateError');
      return { width: 300, height: 100 };
    }),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: vi.fn(),
    drawImage,
  } as unknown as CanvasRenderingContext2D & GPUCanvasContext);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) =>
    done(new Blob(['drawn'], { type })),
  );
  return { drawImage };
}

export const pictureUpload = (text = 'picture') =>
  new File([text], 'me.jpg', { type: 'image/jpeg' });
