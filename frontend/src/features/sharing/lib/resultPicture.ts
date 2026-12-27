import { BODY_COLOR, faceOnBody, NET_FACES, NET_HEIGHT, NET_WIDTH } from '@/shared/lib/cubeNet';
import { type CubeState, splitMoves } from '@/shared/lib/cubeState';
import { type Puzzle, scrambledCube } from '@/shared/lib/puzzles';
import { SIGN, SIGN_SHAPES } from '@/shared/ui/Logo/sign';
import { STICKER_COLORS } from '@/shared/ui/stickerColors';

/** What a picture says about a solve or an average. */
export interface SharedResult {
  /** Such as "Personal best" or "Average of 5". */
  title: string;
  puzzle: Puzzle;
  /** Records are yellow, and nothing else is. */
  isRecord?: boolean;
  /** Such as "9.87". */
  time: string;
  /** Below the time, such as "The fastest in 8.21". */
  note?: string;
  /** Such as "26 December 2026". */
  date: string;
  /** Of a single solve. */
  scramble?: string | null;
  /** Of an average, with brackets around those that do not count. */
  solves?: { time: string; scramble: string | null }[];
}

/** Square, because every messenger shows such a picture as a whole. */
export const SIDE = 1080;
const MARGIN = 84;
const WIDTH = SIDE - 2 * MARGIN;
const FONT = "'Rubik Variable', sans-serif";
/** Up to so many solves stand in one row, and up to so many are in the picture at all. */
const MOST_IN_ROW = 5;
const MOST_TIMES = 12;

/** The mat, the stickers and the digits that the user has chosen in the shop. */
function readLook(canvas: HTMLCanvasElement) {
  const styles = getComputedStyle(canvas);
  const read = (name: string) => styles.getPropertyValue(name).trim();
  return {
    ground: read('--ground'),
    ink: read('--ink'),
    quiet: read('--text-quiet'),
    record: read('--signal-record'),
    onRecord: read('--ink-on-light'),
    digits: { weight: read('--digits-weight') || '600', font: read('--digits-font') || FONT },
    fraction: Number(read('--fraction-size')) || 0.6,
    sticker: (color: string) =>
      read(STICKER_COLORS[color as keyof typeof STICKER_COLORS].slice('var('.length, -1)),
  };
}
type Look = ReturnType<typeof readLook>;

/** Draws the result in the look of the user. The canvas stands on a mat. */
export async function drawResult(canvas: HTMLCanvasElement, result: SharedResult): Promise<void> {
  const look = readLook(canvas);
  const digits = (size: number) => `${look.digits.weight} ${size}px ${look.digits.font}`;
  // Before a font is loaded, the canvas draws the text in another one. Without a
  // connection that is still better than no picture.
  await Promise.allSettled(
    [`400 40px ${FONT}`, `500 40px ${FONT}`, `600 40px ${FONT}`, digits(40)].map((font) =>
      document.fonts.load(font),
    ),
  );

  const context = canvas.getContext('2d')!;
  context.fillStyle = look.ground;
  context.fillRect(0, 0, SIDE, SIDE);
  context.textBaseline = 'alphabetic';

  drawTitle(context, look, result);
  const { solves } = result;
  const cubeOf = (scramble: string | null | undefined) =>
    scramble ? scrambledCube(scramble, result.puzzle) : null;
  const cube = cubeOf(result.scramble);
  const hasNets =
    solves && solves.length <= MOST_IN_ROW && solves.some((solve) => cubeOf(solve.scramble));
  const hasTimes = solves && !hasNets && solves.length <= MOST_TIMES;
  const isFull = cube || hasNets || (hasTimes && solves.length > MOST_IN_ROW);
  // With little below it, the time stands lower, in the middle of the picture.
  const timeBottom = isFull ? 470 : 590;
  drawTime(context, look, digits, result.time, timeBottom);
  if (cube) drawSolve(context, look, result.scramble!, cube);
  else if (hasNets) {
    drawNets(
      context,
      look,
      solves.map(({ time, scramble }) => ({ time, cube: cubeOf(scramble) })),
    );
  } else if (hasTimes) drawTimes(context, look, solves, timeBottom + 160);
  else if (result.note) {
    drawText(context, result.note, MARGIN, timeBottom + 120, `400 48px ${FONT}`, look.quiet);
  }
  drawFoot(context, look, result.date);
}

function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'left',
) {
  context.font = font;
  context.fillStyle = color;
  context.textAlign = align;
  context.fillText(text, x, y);
}

function drawTitle(
  context: CanvasRenderingContext2D,
  look: Look,
  { title, isRecord }: SharedResult,
) {
  if (!isRecord) return drawText(context, title, MARGIN, 136, `600 48px ${FONT}`, look.ink);
  context.font = `600 44px ${FONT}`;
  context.fillStyle = look.record;
  context.beginPath();
  context.roundRect(MARGIN, 84, context.measureText(title).width + 48, 72, 12);
  context.fill();
  drawText(context, title, MARGIN + 24, 136, context.font, look.onRecord);
}

/** As large as it fits, with smaller digits behind the point, as on the clock. */
function drawTime(
  context: CanvasRenderingContext2D,
  look: Look,
  digits: (size: number) => string,
  time: string,
  bottom: number,
) {
  const point = time.indexOf('.');
  const whole = point < 0 ? time : time.slice(0, point);
  const fraction = point < 0 ? '' : time.slice(point);
  const widthOf = (text: string, size: number) => {
    context.font = digits(size);
    return context.measureText(text).width;
  };
  const largest = 330;
  const wanted = widthOf(whole, largest) + widthOf(fraction, largest * look.fraction);
  const size = largest * Math.min(1, WIDTH / wanted);
  const wholeWidth = widthOf(whole, size);
  drawText(context, whole, MARGIN, bottom, digits(size), look.ink);
  const small = digits(size * look.fraction);
  drawText(context, fraction, MARGIN + wholeWidth, bottom, small, look.ink);
}

function drawNet(
  context: CanvasRenderingContext2D,
  look: Look,
  state: CubeState,
  x: number,
  y: number,
  width: number,
) {
  const inRow = Math.sqrt(state.U.length);
  const { corner, inset, step, sticker, radius } = faceOnBody(inRow);
  context.save();
  context.translate(x, y);
  context.scale(width / NET_WIDTH, width / NET_WIDTH);
  const box = (left: number, top: number, side: number, round: number, color: string) => {
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(left, top, side, side, round);
    context.fill();
  };
  for (const face of NET_FACES) {
    box(face.x, face.y, 100, corner, BODY_COLOR);
    [...state[face.face]].forEach((color, index) => {
      const left = face.x + inset + (index % inRow) * step;
      const top = face.y + inset + Math.floor(index / inRow) * step;
      box(left, top, sticker, radius, look.sticker(color));
    });
  }
  context.restore();
}

/** The cube and beside it the moves, in columns. */
function drawSolve(
  context: CanvasRenderingContext2D,
  look: Look,
  scramble: string,
  cube: CubeState,
) {
  const top = 556;
  const width = 420;
  drawNet(context, look, cube, MARGIN, top, width);
  const moves = splitMoves(scramble);
  const columns = moves.length > 24 ? 6 : 4;
  // Of a 4×4×4 there are twice as many.
  const rowHeight = moves.length > 36 ? 44 : 56;
  const left = MARGIN + width + 72;
  const step = (SIDE - MARGIN - left) / columns;
  const font = `500 ${columns > 4 ? 30 : 42}px ${FONT}`;
  moves.forEach((move, index) => {
    const row = Math.floor(index / columns);
    drawText(
      context,
      move,
      left + (index % columns) * step,
      top + 40 + row * rowHeight,
      font,
      look.ink,
    );
  });
}

/** The cubes of an average with their times. */
function drawNets(
  context: CanvasRenderingContext2D,
  look: Look,
  solves: { time: string; cube: CubeState | null }[],
) {
  const gap = 28;
  const width = (WIDTH - gap * (solves.length - 1)) / solves.length;
  const height = (width / NET_WIDTH) * NET_HEIGHT;
  // In the middle between the time and the foot.
  const top = 730 - (height + 64) / 2;
  solves.forEach(({ time, cube }, index) => {
    const x = MARGIN + index * (width + gap);
    if (cube) drawNet(context, look, cube, x, top, width);
    const font = `500 ${time.length > 8 ? 28 : 36}px ${FONT}`;
    const color = time.startsWith('(') ? look.quiet : look.ink;
    drawText(context, time, x + width / 2, top + height + 64, font, color, 'center');
  });
}

function drawTimes(
  context: CanvasRenderingContext2D,
  look: Look,
  solves: NonNullable<SharedResult['solves']>,
  top: number,
) {
  const columns = solves.length > MOST_IN_ROW ? 4 : MOST_IN_ROW;
  const longest = Math.max(...solves.map(({ time }) => time.length));
  const font = `500 ${longest > 9 ? 30 : longest > 7 ? 36 : 44}px ${FONT}`;
  solves.forEach(({ time }, index) => {
    const x = MARGIN + ((index % columns) * WIDTH) / columns;
    const y = top + Math.floor(index / columns) * 84;
    const color = time.startsWith('(') ? look.quiet : look.ink;
    drawText(context, time, x, y, font, color);
  });
}

function drawFoot(context: CanvasRenderingContext2D, look: Look, date: string) {
  const bottom = SIDE - MARGIN;
  const height = 60;
  const scale = height / SIGN.height;
  context.save();
  context.translate(MARGIN, bottom - height + 6);
  context.scale(scale, scale);
  for (const { color, path } of SIGN_SHAPES) {
    context.fillStyle = color;
    context.fill(new Path2D(path));
  }
  context.restore();
  const beside = MARGIN + SIGN.width * scale + 20;
  drawText(context, 'Cubiland', beside, bottom - 8, `600 46px ${FONT}`, look.ink);
  drawText(context, date, SIDE - MARGIN, bottom - 8, `400 38px ${FONT}`, look.quiet, 'right');
}
