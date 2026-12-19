# Cubiland — Design System

**Version:** 1.0  
**Status:** Completed  
**Last Updated:** 2026-12-19

## 1. Overview

The Cubiland Design System defines the visual language, interface components, design tokens, and consistency rules used throughout the platform.

**Visual Direction:** Dark Gamified SaaS

The interface combines a modern SaaS experience with subtle speedcubing-inspired gamification elements.

## 2. Color Palette

### Brand Colors
- Primary Blue: `#3B82F6`
- Rubik Yellow: `#FACC15`
- Rubik Red: `#EF4444`

### Neutral Colors
- Zinc 950: `#09090B`
- Zinc 900: `#111114`
- Zinc 800: `#18181B`
- Zinc 700: `#27272A`
- Zinc 600: `#3F3F46`
- Zinc 500: `#71717A`
- Zinc 400: `#A1A1AA`
- Zinc 300: `#D4D4D8`
- Zinc 50: `#FAFAFA`

### Status Colors
- Success: `#22C55E`
- Warning: `#F59E0B`
- Error: `#EF4444` (error text uses Red 400 `#F87171` for contrast on dark surfaces)
- Info: `#3B82F6`

Full Blue (50–900), Yellow (50–700) and Red (50–700) ramps are kept for
future work.

### Color Roles

Components use role colors, not primitives:

| Role | Color |
|---|---|
| Canvas | Zinc 950 |
| Base surface (cards, dialogs, inputs) | Zinc 900 |
| Raised surface | Zinc 800 |
| Interactive surface (secondary buttons) | Zinc 700 |
| Primary text | Zinc 50 |
| Secondary text | Zinc 300 |
| Muted text | Zinc 400 |
| Subtle border | Zinc 700 |
| Control border | Zinc 500 |
| Actions, navigation, links, progress | Blue 500; hover Blue 400; pressed Blue 600 |
| Links and focus ring | Blue 400 |
| Achievements, rewards, personal bests | Yellow 400 |

Blue marks actions and progress, yellow is reserved for achievements and
rewards, and red for errors and restrained accents. Text on blue, yellow and
red buttons is Zinc 950; pressed blue and red buttons switch to Zinc 50.

## 3. Typography

Inter is used throughout, in six text styles:

| Style | Size / line height | Weight |
|---|---|---|
| H1 | 32 / 40 px | Bold (700) |
| H2 | 24 / 32 px | Semibold (600) |
| H3 | 20 / 28 px | Semibold (600) |
| Body Large | 16 / 24 px | Regular (400) |
| Body | 14 / 20 px | Regular (400) |
| Caption | 12 / 16 px | Medium (500) |

Large numeric displays (for example the timer) use Inter Bold at 80 / 96 px
or 64 / 77 px. Use 14 px or larger for most text; Caption is for supporting
metadata only.

## 4. Spacing & Layout

Spacing uses a 4 px base: 4, 8, 12, 16, 24, 32, 40, 48, 64 and 96 px.

- Component rhythm: 8–16 px internal gaps, 16–24 px control padding,
  24–32 px card padding.
- Content rhythm: 24–32 px between related groups, 48–64 px between major
  sections.
- Hug content vertically, wrap text and use flexible widths instead of
  compressing content.

## 5. Border Radius & Effects

| Element | Radius |
|---|---|
| Buttons and inputs | 8 px |
| Cards and modals | 12 px |
| Badges | Pill |

- Borders: 1 px subtle (Zinc 700) on surfaces, 1 px control (Zinc 500) on
  inputs.
- Elevation: one subtle shadow, Zinc 950 at 24%, y 4 px, blur 16 px,
  reserved for selected surfaces and dialogs.
- No heavy shadows, constant glow or decorative gradients. The original
  logo gradient is a brand asset, not a surface treatment.

## 6. Components

The design defines buttons (Primary, Secondary, Achievement, Destructive),
icon buttons, inputs, checkboxes, radios, switches, dropdowns, cards, course
cards, badges, tooltips, modals, tabs, progress bars, navigation items,
sidebars, headers and tables. Controls are 44 px high, the minimum target
size.

## 7. Component States

| State | Treatment |
|---|---|
| Default | Resting appearance |
| Hover | Lighter fill or border |
| Active | Pressed or selected fill |
| Focus | Visible 2 px Blue 400 ring |
| Disabled | Zinc 700 fill, muted text |
| Error / Success | Red or green border plus an explicit message and symbol |
| Loading | Spinner with busy text, never a blocking overlay |

State is never conveyed by color alone. Feedback takes 150 ms and
transitions 200 ms, easing out; with Reduced Motion, state changes apply
immediately.

## 8. Icons & Illustrations

Icons use Lucide geometry: rounded outline, 24 × 24 px, 2 px strokes, round
caps and joins. Icon-only controls need an accessible label; decorative
icons are hidden from assistive technology.

## 9. Responsive Design

| Breakpoint | Width | Layout |
|---|---|---|
| Desktop | ≥ 1280 px | Expanded navigation, multi-column layouts |
| Tablet | 768–1279 px | Fewer columns, rail or drawer navigation |
| Mobile | ≤ 767 px | Single column, drawer navigation, stacked modal actions |

Every device keeps full functionality; mobile is not a reduced version. The
accessibility target is WCAG 2.2 AA.

## Implementation

The frontend implements these values as CSS custom properties in
`frontend/src/shared/styles/tokens.css` and the shared components in
`frontend/src/shared/ui/`. The development-only `/design-system` page shows
every component state. See the
[frontend README](../../frontend/README.md#design-system).

## 10. Design References

**Figma Design System:** [Cubiland — Figma Design System](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=65-12314&t=kjRGJoPFvCzcoXBv-4)

The Figma Design System is the primary visual reference for all interface implementation and future design updates.