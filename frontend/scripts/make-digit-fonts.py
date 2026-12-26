"""Draw the digit fonts of the shop: figures of stickers, and of seven segments.

A font keeps the timer simple. It only writes text, sixty times a second, and
does not know how its figures look. Both fonts have the characters of a time,
and "D", "N" and "F" for a DNF. Everything else comes from Rubik.

Run it in `frontend` after changing a figure:

    pip install fonttools brotli
    python scripts/make-digit-fonts.py
"""

from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

TARGET = Path("src/shared/styles/fonts")
UNITS = 1000
# As high as a digit of Rubik, so that both stand on the same line.
HEIGHT = 700

type Pen = TTGlyphPen
type Point = tuple[float, float]

# --- Stickers: three columns and five rows, in the proportions of the design. ---
STICKER = HEIGHT / 5.81
STEP = STICKER * 1.2025
RADIUS = STICKER * 0.2
STICKER_FIGURES = {
    "0": "### #.# #.# #.# ###",
    "1": ".#. ##. .#. .#. ###",
    "2": "### ..# ### #.. ###",
    "3": "### ..# ### ..# ###",
    "4": "#.# #.# ### ..# ..#",
    "5": "### #.. ### ..# ###",
    "6": "### #.. ### #.# ###",
    "7": "### ..# ..# ..# ..#",
    "8": "### #.# ### #.# ###",
    "9": "### #.# ### ..# ###",
    ".": ". . . . #",
    ":": ". # . # .",
    "+": "... .#. ### .#. ...",
    "D": "##. #.# #.# #.# ##.",
    "N": "### #.# #.# #.# #.#",
    "F": "### #.. ##. #.. #..",
}

# --- Segments: seven bars with pointed ends. ---
BAR = HEIGHT * 7.8 / 62
SEGMENT_WIDTH = HEIGHT * 33.5 / 62
GAP = HEIGHT * 0.9 / 62
#      a
#    f   b
#      g
#    e   c
#      d
SEGMENT_FIGURES = {
    "0": "abcdef",
    "1": "bc",
    "2": "abged",
    "3": "abgcd",
    "4": "fgbc",
    "5": "afgcd",
    "6": "afgedc",
    "7": "abc",
    "8": "abcdefg",
    "9": "abcdfg",
    # As calculators write them.
    "D": "bcdeg",
    "N": "ceg",
    "F": "aefg",
}


def polygon(pen: Pen, points: list[Point]) -> None:
    pen.moveTo(points[0])
    for point in points[1:]:
        pen.lineTo(point)
    pen.closePath()


def sticker(pen: Pen, left: float, bottom: float) -> None:
    right, top, r = left + STICKER, bottom + STICKER, RADIUS
    pen.moveTo((left + r, bottom))
    pen.qCurveTo((left, bottom), (left, bottom + r))
    pen.lineTo((left, top - r))
    pen.qCurveTo((left, top), (left + r, top))
    pen.lineTo((right - r, top))
    pen.qCurveTo((right, top), (right, top - r))
    pen.lineTo((right, bottom + r))
    pen.qCurveTo((right, bottom), (right - r, bottom))
    pen.closePath()


def draw_stickers(pen: Pen, character: str) -> float:
    rows = STICKER_FIGURES[character].split()
    side = (STEP - STICKER) * 1.6
    for row, stickers in enumerate(rows):
        for column, mark in enumerate(stickers):
            if mark == "#":
                sticker(pen, side + column * STEP, HEIGHT - STICKER - row * STEP)
    return 2 * side + (len(rows[0]) - 1) * STEP + STICKER


def draw_segments(pen: Pen, character: str) -> float:
    side = HEIGHT * 3.4 / 62
    if character in ".:":
        for bottom in (0,) if character == "." else (HEIGHT * 0.22, HEIGHT * 0.66):
            box = (side, bottom, side + BAR, bottom + BAR)
            left, low, right, high = box
            polygon(pen, [(left, low), (left, high), (right, high), (right, low)])
        return 2 * side + BAR
    half, middle = BAR / 2, HEIGHT / 2
    if character == "+":
        lines = [("h", middle)]
        polygon(pen, upright(side + SEGMENT_WIDTH / 2, middle * 0.55, middle * 1.45))
    else:
        used = SEGMENT_FIGURES[character]
        heights = {"a": HEIGHT - half, "g": middle, "d": half}
        lines = [("h", height) for name, height in heights.items() if name in used]
        for name, column, low in (
            ("f", 0, middle),
            ("b", 1, middle),
            ("e", 0, half),
            ("c", 1, half),
        ):
            if name in used:
                x = side + half + column * (SEGMENT_WIDTH - BAR)
                polygon(pen, upright(x, low, low + middle - half))
    for _, y in lines:
        start, end = side + half + GAP, side + SEGMENT_WIDTH - half - GAP
        points = [
            (start, y),
            (start + half, y + half),
            (end - half, y + half),
            (end, y),
            (end - half, y - half),
            (start + half, y - half),
        ]
        polygon(pen, points)
    return 2 * side + SEGMENT_WIDTH


def upright(x: float, low: float, high: float) -> list[Point]:
    half, low, high = BAR / 2, low + GAP, high - GAP
    return [
        (x, low),
        (x - half, low + half),
        (x - half, high - half),
        (x, high),
        (x + half, high - half),
        (x + half, low + half),
    ]


def build(name: str, characters: str, draw) -> None:
    glyphs, metrics = {}, {}
    empty = TTGlyphPen(None)
    glyphs[".notdef"], metrics[".notdef"] = empty.glyph(), (500, 0)
    names = {character: f"uni{ord(character):04X}" for character in characters}
    for character, glyph in names.items():
        pen = TTGlyphPen(None)
        width = draw(pen, character)
        glyphs[glyph] = pen.glyph()
        metrics[glyph] = (round(width), 0)

    font = FontBuilder(UNITS, isTTF=True)
    font.setupGlyphOrder([".notdef", *names.values()])
    font.setupCharacterMap({ord(key): glyph for key, glyph in names.items()})
    font.setupGlyf(glyphs)
    table = font.font["glyf"]
    font.setupHorizontalMetrics(
        {glyph: (width, table[glyph].xMin if table[glyph].numberOfContours else 0)
         for glyph, (width, _) in metrics.items()}
    )
    # The line of Rubik, so that nothing moves when the digits change.
    font.setupHorizontalHeader(ascent=935, descent=-250)
    font.setupNameTable({"familyName": name, "styleName": "Regular"})
    font.setupOS2(sTypoAscender=935, sTypoDescender=-250, sTypoLineGap=0,
                  usWinAscent=935, usWinDescent=250)
    font.setupPost()
    # The same file for the same figures.
    font.font["head"].created = font.font["head"].modified = 0
    font.font.recalcTimestamp = False
    font.font.flavor = "woff2"
    path = TARGET / f"{name.lower().replace(' ', '-')}.woff2"
    font.save(path)
    widths = {key: metrics[glyph][0] / UNITS for key, glyph in names.items()}
    print(path, path.stat().st_size, "bytes", widths)


build("Sticker Digits", "".join(STICKER_FIGURES), draw_stickers)
build("Segment Digits", "".join(SEGMENT_FIGURES) + ".:+", draw_segments)
