import { afterEach, describe, expect, it, vi } from 'vitest';

import { pictureFile } from './pictureFile';

describe('pictureFile', () => {
  afterEach(() => vi.restoreAllMocks());

  /** A browser whose files have these sizes. The type is PNG where it cannot write WebP. */
  function stubCanvas(sizes: Record<string, number>, webp = 'image/webp') {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, asked = '') => {
      const type = asked === 'image/webp' ? webp : asked;
      done(new Blob([new Uint8Array(sizes[type]!)], { type }));
    });
    return document.createElement('canvas');
  }

  it('writes WebP', async () => {
    const file = await pictureFile(stubCanvas({ 'image/webp': 90_000 }));

    expect(file.type).toBe('image/webp');
  });

  it('writes JPEG when the browser can only write a PNG that is too large', async () => {
    const sizes = { 'image/png': 1_200_000, 'image/jpeg': 200_000 };
    expect((await pictureFile(stubCanvas(sizes, 'image/png'))).type).toBe('image/jpeg');

    const small = { 'image/png': 300_000 };
    expect((await pictureFile(stubCanvas(small, 'image/png'))).type).toBe('image/png');
  });

  it('gives up some quality when the picture is too large otherwise', async () => {
    const canvas = document.createElement('canvas');
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type, quality = 1) =>
      done(new Blob([new Uint8Array(1_250_000 * quality)], { type })),
    );

    const file = await pictureFile(canvas);

    expect(file.type).toBe('image/jpeg');
    expect(file.size).toBe(875_000);
  });
});
