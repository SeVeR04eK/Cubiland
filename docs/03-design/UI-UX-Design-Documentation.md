# Cubiland — UI/UX Design Documentation

**Status:** Implemented for the pages that exist; see the [Sitemap](Sitemap.md), section 4  
**Version:** 2.0  
**Last Updated:** 2026-12-24

## 1. Overview

This document provides an overview of the UI/UX design and visual interface of Cubiland.

The complete design, including the high-fidelity UI screens and the design system, is maintained in Figma.

Version 2.0 is the redesign of December 2026. Its idea is the mat and the sheet: the cube, the clock and everything the user does lie on a dark mat, and everything they read or fill in lies on a white sheet. The details are in these documents:

- [Design System](Design-System.md) — colors, typography, components and states.
- [Sitemap](Sitemap.md) — pages and navigation.
- [User Flows](User-Flows.md) — the main journeys, with their screens.

## 2. Figma Design File

**Figma Project:** [Cubiland — Figma Design](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=1-845&t=kjRGJoPFvCzcoXBv-1)

The Figma file contains:

| Page | Contents |
|---|---|
| 01 - Architecture | Sitemap and user flow diagrams of November 2026 |
| 02 - Wireframes | Early structural layouts of the screens |
| 03 - UI Design | The new design: all screens, Foundations and Components |

The page "03 - UI Design" is divided into sections: Start page, Account access, Overview, Learn, Algorithms, Practice, Timer, Statistics, Profile and account, Shop and Premium, When something goes wrong, Foundations, and Components. Each section begins with a short note about its idea and its open points.

There are 82 screens, 55 for a desktop (1440 px) and 27 for a phone (390 px), and four boards with the foundations, controls, dialogs and messages.

## 3. Design Status

| Deliverable | Status |
|---|---|
| High-Fidelity UI | Completed for desktop; the main pages also for a phone |
| Design System | Completed |
| Sitemap | Updated in this documentation; the Figma diagram shows the earlier structure |
| User Flows | Updated in this documentation; the Figma diagrams show the earlier structure |
| Wireframes | Completed for version 1.0; not updated |
| Interactive Prototype | Not available: the new screens are not linked yet |
| Frontend | Shows version 1.0, except for the new logo |

### Open Points

The design marks these points as not decided or as samples:

| Area | Open point |
|---|---|
| Statistics | Which long-term trends belong to Premium |
| Profile | Achievements, stars, levels and coins are decided in [BUSINESS_RULES.md](../02-requirements/BUSINESS_RULES.md), sections 7 to 9 |
| Shop and Premium | The items and their prices are decided in [BUSINESS_RULES.md](../02-requirements/BUSINESS_RULES.md), section 10. What belongs to Free or Premium is a sample; Stripe as the payment service is not final |
| Algorithms, CFOP drills | Planned after the first release |

The layout between 390 px and 1440 px is not designed yet.

## 4. Source of Truth

The Figma page "03 - UI Design" is the primary source of truth for Cubiland's visual design. The wireframes and architecture diagrams are earlier work; where they differ, the UI Design page applies.

Any future UI implementation or modifications should follow the latest approved designs and established Design System.

## 5. Design Export

A machine-readable snapshot of the Figma file lives in `frontend/design/`. It is produced by the `figma-design-export` Figma plugin (a separate repository), which reads the file through Figma's Plugin API, so it is not subject to the Figma REST API or MCP rate limits.

The frontend is implemented from this snapshot:

| Path | Contents |
|---|---|
| `variables.json` | Design tokens with values for every mode; the design defines colors only |
| `styles.json` | Text styles, and the paint styles of version 1.0 |
| `components.json` | Component masters, variants and component properties |
| `document.json` | Index of pages, sections and screens |
| `screens/` | Full layer tree of every screen (layout, styles, text) |
| `svg/`, `images/` | Icons, logo, cube pictures and image fills |
| `export.json` | Export metadata: counts, fonts used, warnings |
| `README.md` | Description of the export format |

New screens use the "Cubiland" variables and the text styles set in Rubik. The export lists both twice, as the originals and as copies with the same values. It also still contains the "Cubing Dark" variables and paint styles of version 1.0. Do not use them for new screens, but keep them in Figma for now: the new screens still take their white from the old variable `text/on-primary`.

`png/` (screenshots of every screen, used for visual comparison) is not committed because of its size; it is listed in `.gitignore`. Re-run the plugin to regenerate it.

To update the snapshot after a design change, run the plugin on the whole file in the Figma desktop app and replace the contents of `frontend/design/` with the new export.

## 6. Future Updates

Any significant changes to the UI/UX design should be reflected in the Figma project, this documentation and the design export in `frontend/design/`.