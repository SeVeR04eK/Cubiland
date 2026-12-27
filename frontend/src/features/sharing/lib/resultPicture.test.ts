import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { drawResult, type SharedResult, SIDE } from './resultPicture';

interface Drawn {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
}

/** jsdom draws nothing, so this notes the texts and counts the filled shapes. */
function fakeCanvas() {
  const texts: Drawn[] = [];
  const shapes = { count: 0 };
  let font = '';
  const sizeOf = () => Number(/([\d.]+)px/.exec(font)![1]);
  const context = {
    get font() {
      return font;
    },
    set font(value: string) {
      font = value;
    },
    textAlign: 'left',
    measureText: (text: string) => ({ width: text.length * sizeOf() * 0.6 }),
    fillText(text: string, x: number, y: number) {
      if (text) texts.push({ text, x, y, width: text.length * sizeOf() * 0.6, size: sizeOf() });
    },
    fill: () => void shapes.count++,
    ...Object.fromEntries(
      ['fillRect', 'beginPath', 'roundRect', 'save', 'restore', 'translate', 'scale'].map(
        (name) => [name, () => {}],
      ),
    ),
  };
  const canvas = document.createElement('canvas');
  vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  return { canvas, texts, shapes };
}

async function draw(result: Partial<SharedResult>) {
  const { canvas, texts, shapes } = fakeCanvas();
  await drawResult(canvas, {
    title: 'Solve',
    puzzle: 'CUBE_3',
    time: '9.87',
    date: '26 December 2026',
    ...result,
  });
  return { texts, words: texts.map(({ text }) => text), shapes: shapes.count };
}

const solves = (count: number, scramble: string | null = "R U R'") =>
  Array.from({ length: count }, (_, index) => ({ time: `${index + 10}.00`, scramble }));

/** Of a cube: six bodies with nine stickers each. The sign has three shapes. */
const NET = 60;
const SIGN = 3;

describe('drawResult', () => {
  beforeEach(() => {
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: vi.fn(async () => []) },
    });
    vi.stubGlobal('Path2D', class {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, 'fonts');
  });

  it.each([
    ['CUBE_2', "R U R'", 6 * 5],
    ['CUBE_3', "R U R'", 6 * 10],
    ['CUBE_4', "Rw U R'", 6 * 17],
  ] as const)('draws the %s with all its stickers', async (puzzle, scramble, count) => {
    expect((await draw({ puzzle, scramble })).shapes).toBe(count + SIGN);
  });

  it('leaves out a cube whose scramble it cannot read', async () => {
    const { shapes, words } = await draw({ scramble: 'turn the top face' });
    expect(shapes).toBe(SIGN);
    expect(words).not.toContain('turn');
  });

  it('shows the time, the cube and the moves of a solve', async () => {
    const { words, shapes } = await draw({ scramble: "R U2 F'" });
    expect(words).toEqual(['Solve', '9', '.87', 'R', 'U2', "F'", 'Cubiland', '26 December 2026']);
    expect(shapes).toBe(NET + SIGN);
  });

  it('puts the title of a record on yellow', async () => {
    const { shapes } = await draw({ title: 'Personal best', isRecord: true });
    expect(shapes).toBe(SIGN + 1);
  });

  it('shows a cube for each solve of a short average', async () => {
    const { words, shapes } = await draw({ solves: solves(5) });
    expect(words).toContain('14.00');
    expect(shapes).toBe(5 * NET + SIGN);
  });

  it('shows only the times of a longer one, or without the scrambles', async () => {
    const longer = await draw({ solves: solves(12) });
    expect(longer.words).toContain('21.00');
    expect(longer.shapes).toBe(SIGN);
    expect((await draw({ solves: solves(5, null) })).shapes).toBe(SIGN);
  });

  it('has a note in place of very many times', async () => {
    const { words } = await draw({ solves: solves(50), note: 'The fastest in 8.21' });
    expect(words).toContain('The fastest in 8.21');
    expect(words).not.toContain('10.00');
  });

  it.each(['9.87', '1:02.45+', '1:23:45.67', 'DNF'])(
    'keeps %s within the picture',
    async (time) => {
      const { texts } = await draw({ time, solves: solves(12), scramble: null });
      for (const { x, width } of texts.filter(({ size }) => size > 60)) {
        expect(x + width).toBeLessThanOrEqual(SIDE - 80);
      }
    },
  );

  it('is drawn in another font when the right one cannot be loaded', async () => {
    vi.mocked(document.fonts.load).mockRejectedValue(new Error('offline'));
    expect((await draw({})).words).toContain('Cubiland');
  });
});
