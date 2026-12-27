# Cubiland — Design System

**Version:** 2.0  
**Status:** Implemented in the frontend  
**Last Updated:** 2026-12-24

## 1. Overview

The Cubiland Design System defines the visual language, interface components,
design tokens, and consistency rules used throughout the platform. Version 2.0
replaces the dark "Cubing Dark" system of version 1.0.

**Visual Direction:** the mat and the sheet

Cubers solve on a dark mat. The cube, the clock and everything the user does
lie on the mat. Everything the user reads or fills in lies on a white sheet,
which is dark grey in the dark theme. Only the share of the two changes from page to page.

| Layout | Used for | Desktop (1440 px) |
|---|---|---|
| Band | Overview, courses, algorithms, statistics, profile, shop | Mat across the top, sheet below |
| Split | Course, lesson, one algorithm, practice, account, settings, signing in | Mat on the left, 520–760 px (840 px when signing in); sheet on the right |
| Side sheet | Timer with its session | Sheet 352 px on the right; it leaves during a solve |
| Mat only | Solving, drills, a finished lesson, a missing page | No sheet |

On a phone the mat stands above the sheet.

## 2. Color Palette

These are the colors of the light theme. Section "Dark theme" has those that differ
in the dark one.

All colors are variables of the "Cubiland" collection. In Figma, white sheets
and white text on buttons still use the variable `text/on-primary` of the old
"Cubing Dark" collection. It is the same white: read it as Sheet/Ground or
Action/Text, and do not delete it before these places are changed.

### Mat (dark ground)

| Variable | Color | Use |
|---|---|---|
| Mat/Ground | `#17191E` | Dark ground |
| Mat/Deep | `#0F1115` | Darker ground |
| Mat/Raised | `#22252C` | Panels and menus on the mat |
| Mat/Control | `#30353F` | Buttons, empty stickers |
| Mat/Line | `#6A7180` | Borders of controls |
| Mat/Text | `#98A0AE` | Second text |
| Mat/Text light | `#D5D9E0` | Longer text |
| Mat/Ink | `#F6F7F9` | Main text |
| Mat/Shadow | `#0B0D10` | The flat shadow under a cube |

### Sheet (white ground)

| Variable | Color | Use |
|---|---|---|
| Sheet/Ground | `#FFFFFF` | White ground |
| Sheet/Soft | `#F2F4F7` | Practice boxes, selected rows |
| Sheet/Line | `#DADFE6` | Rules, empty stickers, loading shapes |
| Sheet/Border | `#868E9C` | Borders of fields |
| Sheet/Text | `#555C69` | Second text |
| Sheet/Ink | `#17191E` | Main text |

### Brand and Actions

| Variable | Color | Use |
|---|---|---|
| Brand/Azure | `#237AF8` | Logo, progress, active navigation line |
| Brand/Cobalt | `#0045D4` | Logo, links on the sheet |
| Brand/Sky | `#6BA6FF` | Links and lines on the mat |
| Action/Ground | `#1763EA` | Buttons, chart marks, focus ring, what is chosen or done |
| Action/Hover | `#1252C4` | Pointer over a button |
| Action/Pressed | `#0E44A6` | Pressed button |
| Action/Busy | `#4A6FB8` | Button that is working |
| Action/Text | `#FFFFFF` | Text on buttons |

### Signals

| Variable | Color | Use |
|---|---|---|
| Signal/Record | `#FFD21F` | Personal bests, stars |
| Signal/Ready | `#0B7A41` | Timer ready to start, success on the sheet |
| Signal/Ready light | `#35D488` | Success on the mat |
| Signal/Stop | `#C8261B` | Errors, DNF, deleting |
| Signal/Stop light | `#FF7468` | Holding the timer, errors on the mat |
| Signal/Stop soft | `#FCEDEB` | Soft red ground |

### Chart Lines

Each average has the same color in every chart, one for the mat and one for the sheet.
Every pair of them can be told apart, also with color blindness (CVD ΔE of at least 8),
and all have a contrast of at least 3:1 with their ground.

| Variable | On the mat | On the sheet |
|---|---|---|
| Average/Mo3 | `#CB5910` | `#F96008` |
| Average/Ao5 | `#08B6A6` | `#1F9EA9` |
| Average/Ao12 | `#237AF8` | `#1763EA` |
| Average/Ao25 | `#DF277D` | `#FC4895` |
| Average/Ao50 | `#3BBC09` | `#196400` |
| Average/Ao100 | `#B484E3` | `#7700AB` |
| Mean, dashed | `#F6F7F9` | `#17191E` |

### Dark Theme

The export has no frames for it. Only the sheet changes. The mat is dark in both
themes and stays in the color that the user has chosen in the shop.

| Variable | Light | Dark |
|---|---|---|
| Sheet/Ground | `#FFFFFF` | `#22252C` |
| Sheet/Soft | `#F2F4F7` | `#2C3038` |
| Sheet/Line | `#DADFE6` | `#3B404B` |
| Sheet/Border | `#868E9C` | `#7D8594` |
| Sheet/Text | `#555C69` | `#A9B0BD` |
| Sheet/Ink | `#17191E` | `#F1F3F6` |
| Links on the sheet | Brand/Cobalt | Brand/Sky |
| What is chosen or done, as a mark | Action/Ground | Brand/Azure |
| What is chosen or done, in words | Action/Ground | Brand/Sky |
| Success on the sheet | Signal/Ready | Signal/Ready light |
| Errors on the sheet | Signal/Stop | Signal/Stop light |
| Signal/Stop soft | `#FCEDEB` | `#42262A` |
| Chart lines on the sheet | as on the sheet | as on the mat |
| Pieces that do not matter, on the sheet | `#E3E7ED`, `#CDD3DC`, `#B3BAC6` | `#565D6B`, `#454B57`, `#363B45` |
| Pieces that do not matter, flat | `#C9CDD5` | `#6B7280` |

- Text has a contrast of at least 4.5:1 with its ground, marks and borders of
  fields at least 3:1.
- What was chosen is white on black in the light theme and black on white in the
  dark one.
- Paper stays white: the algorithm sheet prints the same in both themes.

### Color Rules

- Blue is for what the user can do and what they have done.
- Yellow is only for records and stars. It is too light for text or thin lines
  on the sheet, so text on it is always black (`#17191E`), in both themes.
- Red and green are the traffic light of the timer, errors and success.
- All other bright colors are cube stickers.
- Azure is for marks and lines. Links on the sheet use Cobalt, and Sky in the dark
  theme, which have more contrast there.

### Cube Colors

A cube drawn in space uses three tones for each color, like the folded planes
of the logo. Flat stickers use one. These colors are not variables; the values
come from the cube pictures in the export.

| Color | Top | Front | Right | Flat sticker |
|---|---|---|---|---|
| White | `#FFFFFF` | `#EDEFF3` | `#D5DAE2` | `#FFFFFF` |
| Yellow | `#FFDC45` | `#FFC91C` | `#E8A400` | `#FFD21F` |
| Green | `#24C26F` | `#12A259` | `#0A7A42` | `#15A85B` |
| Blue | `#3A8BFF` | `#237AF8` | `#0045D4` | `#237AF8` |
| Red | `#F24A3F` | `#DE2F25` | `#B3180F` | `#E3342B` |
| Orange | `#FF9238` | `#FA7414` | `#D95300` | `#FF7F1F` |
| Pieces that do not matter | `#4B515D` | `#3A3F49` | `#2B2F37` | `#C9CDD5` |

### Shop Mats

A mat from the shop replaces the dark ground: Moss `#1D3A2C`, Night `#15264A`,
Brick `#4A2019` and Plum `#3B1E42`. The default mat is called Slate. The deeper and
the raised ground are the same colour darker and lighter. Quiet text is `#B9BFC9` on
them instead of `#98A0AE`, which is too dark on a coloured ground.

The sticker sets of the shop replace the colours above, with a tone for each face as
well. They and the mats are in `frontend/src/shared/styles/looks.css`.

## 3. Typography

Everything is set in **Rubik**. It was drawn for an exhibition about the
Rubik's Cube, and its soft corners match the stickers and the logo.

Sizes are font size / line height in px:

| Style | Desktop | Phone | Weight |
|---|---|---|---|
| Start page | 84 / 86 | 46 / 49 | SemiBold (600) |
| Lesson title | 60 / 66 | 40 / 45 | SemiBold (600) |
| Page title | 48 / 54 | 34 / 40 | SemiBold (600) |
| Section title | 28 / 34 | 24 / 30 | SemiBold (600) |
| Dialog title | 25 / 31 | – | SemiBold (600) |
| Row title | 20 / 28 | 19 / 26 | SemiBold (600), quiet: Medium (500) |
| Tile title or label | 20 / 24 | 16 / 20 | SemiBold (600) on desktop, Medium (500) on a phone |
| Lead | 20 / 32 | 18 / 28 | Regular (400) |
| Reading text | 17 / 28 | 17 / 27 | Regular (400), strong: Medium (500) |
| Button | 17 / 24 | 17 / 24 | Medium (500) |
| Field | 17 / 24 | 17 / 24 | Regular (400) |
| Label | 16 / 24 | 16 / 24 | Medium (500), quiet: Regular (400), strong: SemiBold (600) |
| Small | 14 / 20 | 14 / 20 | Regular (400), strong: Medium (500) |
| Tag | 13 / 18 | 13 / 18 | SemiBold (600) |
| Tab bar | – | 12 / 16 | Medium (500) |
| Scramble | 32 / 50 | 25 / 38 | Medium (500) |
| Moves | 32 / 44 | 25 / 34 | Medium (500) |
| Algorithm in a list | 15 / 22 | 16 / 22 | Regular (400) |
| Wordmark | 21 / 28 | 19 / 28 | SemiBold (600) |

- Titles are set slightly tighter; `styles.json` has the letter spacing.
- Longer scrambles have smaller desktop styles, 24 / 40 and 22 / 34.
- Each move of a scramble stands in a cell of equal width.
- Times use figures of equal width. The decimals are about 62% of the size of
  the seconds: the clock is 300 px when ready and 420 px while running on a
  desktop, 136 px and 158 px on a phone.

## 4. Spacing & Layout

The design has no spacing variables. The screens mostly use these steps:

- Inside controls and rows: 4, 6, 8, 10, 12 and 16 px.
- Padding of buttons, rows and panels: 14, 16, 18, 20, 24 and 28 px.
- Between groups and sections: 24, 32, 36, 48, 56, 72 and 80 px.
- Page margins: 80 px on a desktop, 20 px on a phone.

## 5. Border Radius & Effects

| Element | Radius |
|---|---|
| Buttons, fields, filters, messages, rows in a menu | 8 px |
| Dialogs and menus | 12 px |
| Selected part of a choice, loading shapes | 6 px |
| Switch knob | 5 px |
| Tags | 4 px |

- Borders are 1 px. A focused field and a field with an error have 2 px.
- There are no shadow or blur effects. The only shadow is the flat shape under
  a cube.
- Behind a dialog the page is covered with `#090A0D` at 72%.

## 6. Logo

- The logo always stands on the mat. Its L is white and its fold is dark, so on
  a white or blue ground a part of it disappears.
- The app icon places it on a dark tile.

## 7. Components

The shared components are in the "Components" section of the Figma page
"03 - UI Design".

| Component | Variants | Size |
|---|---|---|
| Button | Main, Second on mat, Third on mat, Second on sheet, Delete, Not yet possible | Large 52 px, small 44 px high |
| Filter | Selected or not | 44 px on a desktop, 40 px on a phone |
| Field | Default, focus, error; optional link, help text and "show password" | 52 px high |
| Switch | On, off | 48 × 28 px |
| Checkbox | On, off, in the color of what it stands for | 20 × 20 px in a row of 40 px, on a phone 44 px |
| Record | Label such as "PB" or "New today" | 22 px high |
| Navigation | Active page; signed in or guest | 76 px high, top of every desktop page |
| Top bar | Logo or a way back; account, text or empty | 60 px high, top of every phone page |
| Tab bar | Active page | 72 px high, bottom of the main phone pages |
| Logo, icons | See sections 6 and 9 | |

The boards "20-02 Controls", "13-01 Dialogs" and "13-02 Messages, loading and
menus" also show links, tabs, a choice of two to four values, dialogs,
messages, loading shapes, the session list and the account menu.

- **Buttons:** one main action on each screen; the others step back.
- **Fields:** the label stands above and stays visible, help stands below. An
  error takes the place of the help and says how to correct it.
- **Dialogs:** the title says what happens and the first button repeats it. Red
  is only for things that cannot be brought back.
- **Messages:** they appear at the foot of the page, with an action such as
  "Undo" or "Try again" when there is one. One with an action, or about something
  that failed, stays until the user closes it or goes on; the others leave after
  five seconds.

## 8. Component States

| State | Treatment |
|---|---|
| Pointer over it | Action/Hover |
| Pressed | Action/Pressed |
| Keyboard focus | 3 px Action/Ground ring with a 3 px gap; fields get a 2 px border |
| Working | Action/Busy, with the text of what is happening ("Saving") |
| Not yet possible | Sheet/Line ground, Sheet/Text label that says why or when |
| Error | Signal/Stop border, warning icon and a message |
| Selected | White ground in filters, dark ground in choices, blue line in tabs and navigation |
| Loading | Gray shapes in place of the content |

State is never conveyed by color alone.

### Timer States

| State | Mat | Clock |
|---|---|---|
| Ready | Dark | White |
| Inspection | Dark | One sticker for each second |
| Holding | Dark | Signal/Stop light |
| Ready to start | Signal/Ready, the whole screen | White, larger |
| Running | Dark | White, larger |

From holding to stopping, only the clock is on the screen. Its middle is at the
same point during the inspection, the hold and the solve. In the frames the
countdown stands 21 px higher; the app differs, so that the digits do not jump.

## 9. Icons & Pictures

- **Icons:** Lucide geometry, rounded outline, 2 px strokes at 24 px. At other
  sizes the stroke scales with the icon. Icon-only controls need an accessible
  label; decorative icons are hidden from assistive technology.
- **Cube pictures:** every cube shows a real state, worked out from the moves.
  Pieces that do not matter for a step are gray. Arrows show the direction of a
  turn or where pieces travel. An arrow is white with a dark outline, so that it is
  seen on white stickers too, and goes around a layer whose face cannot be seen.
  PLL and OLL cases are drawn from above.
- **Scrambles** are shown as a flat net with all six sides, so that they can be
  checked against the cube in the hand. A cube in space hides three sides, so it is
  used for lessons and as a picture only. Here the app differs from the frames.
- **Stickers count:** Cubiland counts stickers instead of drawing rings and
  bars. One sticker is one lesson, one solve, one second or one question.
- **User picture:** a cube face made from the user's name, or a picture that the user
  has uploaded, with the same corners. The frames show only the cube face.

## 10. Responsive Design

| Layout | Drawn at | Navigation | Content |
|---|---|---|---|
| Desktop | 1440 px | Navigation at the top | Mat and sheet side by side or as a band |
| Phone | 390 px | Top bar and tab bar | Single column, mat above sheet |

The widths in between are not designed, and not every desktop screen has a
phone version (see the [Sitemap](Sitemap.md)). The app uses the layout for
phones up to 959 px, and above that keeps the content at most 1280 px wide.

Every device keeps full functionality; mobile is not a reduced version. The pages
work from a width of 320 px, also with wider letters and more space between lines.

The accessibility target is WCAG 2.2 AA. With a contrast theme of Windows the
colours of the user replace those of this document. Stickers, bars and other marks
keep theirs, because the colour is all there is to see.

## 11. Implementation

The CSS custom properties in `frontend/src/shared/styles/tokens.css` hold the
values of this document, and `frontend/src/shared/ui/` the shared components.
The development-only `/design-system` page shows them all. See the
[frontend README](../../frontend/README.md#design-system).

The design does not define motion. The app uses 150 ms for feedback, 200 ms for
transitions and 280 ms for what rises from the foot of a phone. Only position,
opacity and clipping are animated, and nothing that people use all the time, such
as the navigation. The one exception is the clock: it glides between its place in
the page and the middle of the screen, because it would jump otherwise. With
Reduced Motion, state changes apply immediately.

## 12. Design References

**Figma Foundations:** [Cubiland — Foundations](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=210-14402)

The Foundations and Components sections in Figma are the primary visual
reference for all interface implementation and future design updates.
