# Cubiland — UI/UX Design Documentation

**Status:** Completed  
**Version:** 1.0  
**Last Updated:** 2026-12-19

## 1. Overview

This document provides an overview of the UI/UX design and visual interface of Cubiland.

The complete design, including wireframes, high-fidelity UI screens, design system, and interactive prototype, is maintained in Figma.

## 2. Figma Design File

**Figma Project:** [Cubiland — Figma Design](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=1-845&t=kjRGJoPFvCzcoXBv-1)

The Figma file contains:

- Design System — colors, typography, components, and design tokens.
- Sitemap — application structure and navigation hierarchy.
- User Flows — key user journeys and interactions.
- Wireframes — initial structural layouts of application screens.
- High-Fidelity UI — final visual designs of all application screens.
- Interactive Prototype — interactive navigation and interface behavior.

## 3. Design Status

| Deliverable | Status |
|---|---|
| Design System | Completed |
| Sitemap | Completed |
| User Flows | Completed |
| Wireframes | Completed |
| High-Fidelity UI | Completed |
| Interactive Prototype | Completed |
| UI Audit | Completed |

## 4. Source of Truth

The Figma project is the primary source of truth for Cubiland's visual design.

Any future UI implementation or modifications should follow the latest approved designs and established Design System.

## 5. Design Export

A machine-readable snapshot of the Figma file lives in `frontend/design/`. It is produced by the `figma-design-export` Figma plugin (a separate repository), which reads the file through Figma's Plugin API, so it is not subject to the Figma REST API or MCP rate limits.

The frontend is implemented from this snapshot:

| Path | Contents |
|---|---|
| `variables.json` | Design tokens (colors, spacing, radii, …) with values for every mode |
| `styles.json` | Paint, text, effect and grid styles |
| `components.json` | Component masters, variants and component properties |
| `document.json` | Index of pages, sections and screens |
| `screens/` | Full layer tree of every screen (layout, styles, text) |
| `svg/`, `images/` | Icons, logo and image fills |
| `export.json` | Export metadata: counts, fonts used, warnings |
| `README.md` | Description of the export format |

`png/` (screenshots of every screen, used for visual comparison) is not committed because of its size; it is listed in `.gitignore`. Re-run the plugin to regenerate it.

To update the snapshot after a design change, run the plugin on the whole file in the Figma desktop app and replace the contents of `frontend/design/` with the new export.

## 6. Future Updates

Any significant changes to the UI/UX design should be reflected in the Figma project, this documentation and the design export in `frontend/design/`.