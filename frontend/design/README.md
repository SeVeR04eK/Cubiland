# Design export: Cubiland — UX/UI Design

Exported by figma-design-export 0.1.0 on 2026-12-24T12:00:00.858Z (scope: file).
This folder is a read-only snapshot of a Figma file, made for scripts and AI agents that
rebuild the UI. Start with `document.json`, then open the screen JSON and PNG you need.

## Files

- `export.json`: metadata, counts, fonts used, warnings raised during export.
- `document.json`: pages → sections → screens. Each screen links its `file` (node tree),
  `png` (render) and, for very large screens, `parts` (one PNG per top-level child).
- `screens/<page>/<screen>--<id>.json`: the full node tree of one screen.
- `components.json`: component masters and sets (local ones found while walking, plus
  every master referenced by an instance), with variant and property definitions.
- `variables.json`: variable collections, modes and variables, with raw values per mode
  (`valuesByMode`, aliases kept) and final values (`resolvedValuesByMode`).
- `styles.json`: paint, text, effect and grid styles (local plus referenced).
- `assets.json`: index of `svg/` and `images/`.
- `png/`: screen renders. `svg/`: icons and logos. `images/<hash>.<ext>`: image fills,
  matched by the `imageHash` of IMAGE paints.

## Conventions

- Ids are Figma node ids. File names are `<slug>--<safe-id>`: slug = lowercase ASCII with
  other characters replaced by `-` (max 60, `node` if empty); safe-id = the id with
  non-alphanumerics replaced by `-` (`65:12314` → `65-12314`).
- A missing property means its default value (table below). `"MIXED"` means the value
  differs across the node (e.g. several fonts in one text); see `segments`.
- Non-integer numbers are rounded to 3 decimals. Colours `{ r, g, b[, a] }` are 0–1 and
  carry `hex` (`#RRGGBB`, or `#RRGGBBAA` when alpha < 1), computed before rounding.
- `children` are in Figma layer order: the first child is the bottom-most layer.
- `x`/`y` are relative to the parent; `absoluteBoundingBox` is in canvas coordinates.
- Paths inside JSON files are relative to the root of this folder.
- `{ "type": "VARIABLE_ALIAS", "id": … }` in `boundVariables`, paints or values points to
  an entry of `variables.json`. `*StyleId` values point to `styles.json`.
- Instances carry `mainComponent` (id, name, key, remote, component set). Text nodes
  carry `segments` when their styling varies. Nodes exported as SVG carry `svg`.

## Node properties and defaults

| Group | Applies when | Property | Default (omitted when equal) |
|---|---|---|---|
| Base | always | `visible` | true |
|  |  | `opacity` | 1 |
|  |  | `blendMode` | PASS_THROUGH or NORMAL |
|  |  | `isMask` | false |
|  |  | `maskType` | "ALPHA" |
|  |  | `x` | always written |
|  |  | `y` | always written |
|  |  | `width` | always written |
|  |  | `height` | always written |
|  |  | `rotation` | 0 |
|  |  | `absoluteBoundingBox` | always written |
|  |  | `constraints` | {"horizontal":"MIN","vertical":"MIN"} |
|  |  | `minWidth` | null |
|  |  | `maxWidth` | null |
|  |  | `minHeight` | null |
|  |  | `maxHeight` | null |
|  |  | `layoutAlign` | "INHERIT" |
|  |  | `layoutGrow` | 0 |
|  |  | `layoutPositioning` | "AUTO" |
|  |  | `layoutSizingHorizontal` | "FIXED" |
|  |  | `layoutSizingVertical` | "FIXED" |
| Container | always | `layoutMode` | "NONE" |
|  |  | `clipsContent` | always written |
|  |  | `layoutGrids` | [] |
|  |  | `gridStyleId` | "" |
|  |  | `overflowDirection` | "NONE" |
|  |  | `numberOfFixedChildren` | 0 |
| Auto layout | layoutMode is not NONE | `layoutWrap` | always written |
|  |  | `primaryAxisSizingMode` | always written |
|  |  | `counterAxisSizingMode` | always written |
|  |  | `primaryAxisAlignItems` | always written |
|  |  | `counterAxisAlignItems` | always written |
|  |  | `counterAxisAlignContent` | always written |
|  |  | `paddingLeft` | always written |
|  |  | `paddingRight` | always written |
|  |  | `paddingTop` | always written |
|  |  | `paddingBottom` | always written |
|  |  | `itemSpacing` | always written |
|  |  | `counterAxisSpacing` | always written |
|  |  | `itemReverseZIndex` | always written |
|  |  | `strokesIncludedInLayout` | always written |
| Grid layout | layoutMode is GRID | `gridRowCount` | always written |
|  |  | `gridColumnCount` | always written |
|  |  | `gridRowGap` | always written |
|  |  | `gridColumnGap` | always written |
|  |  | `gridRowSizes` | always written |
|  |  | `gridColumnSizes` | always written |
| Grid child | parent layoutMode is GRID | `gridRowAnchorIndex` | always written |
|  |  | `gridColumnAnchorIndex` | always written |
|  |  | `gridRowSpan` | always written |
|  |  | `gridColumnSpan` | always written |
|  |  | `gridChildHorizontalAlign` | always written |
|  |  | `gridChildVerticalAlign` | always written |
| Fills | always | `fills` | [] |
|  |  | `fillStyleId` | "" |
| Strokes | strokes is not empty | `strokes` | always written |
|  |  | `strokeStyleId` | "" |
|  |  | `strokeWeight` | always written |
|  |  | `strokeTopWeight` | always written |
|  |  | `strokeRightWeight` | always written |
|  |  | `strokeBottomWeight` | always written |
|  |  | `strokeLeftWeight` | always written |
|  |  | `strokeAlign` | always written |
|  |  | `strokeCap` | always written |
|  |  | `strokeJoin` | always written |
|  |  | `strokeMiterLimit` | always written |
|  |  | `dashPattern` | [] |
| Corners | always | `cornerRadius` | 0 |
|  |  | `cornerSmoothing` | 0 |
| Corner detail | cornerRadius is MIXED | `topLeftRadius` | always written |
|  |  | `topRightRadius` | always written |
|  |  | `bottomLeftRadius` | always written |
|  |  | `bottomRightRadius` | always written |
| Effects | always | `effects` | [] |
|  |  | `effectStyleId` | "" |
| Variables | always | `boundVariables` | {} |
|  |  | `explicitVariableModes` | {} |
| Components | always | `key` | always written |
|  |  | `description` | "" |
|  |  | `remote` | false |
|  |  | `componentPropertyDefinitions` | {} |
|  |  | `componentPropertyReferences` | {} |
|  |  | `variantProperties` | null |
|  |  | `componentProperties` | {} |
|  |  | `overrides` | [] |
|  |  | `isExposedInstance` | false |
| Text | always | `characters` | always written |
|  |  | `fontName` | always written |
|  |  | `fontSize` | always written |
|  |  | `fontWeight` | always written |
|  |  | `textAlignHorizontal` | always written |
|  |  | `textAlignVertical` | always written |
|  |  | `textAutoResize` | always written |
|  |  | `textTruncation` | "DISABLED" |
|  |  | `maxLines` | null |
|  |  | `textCase` | "ORIGINAL" |
|  |  | `textDecoration` | "NONE" |
|  |  | `letterSpacing` | always written |
|  |  | `lineHeight` | always written |
|  |  | `paragraphSpacing` | 0 |
|  |  | `paragraphIndent` | 0 |
|  |  | `listSpacing` | 0 |
|  |  | `leadingTrim` | "NONE" |
|  |  | `textStyleId` | "" |
|  |  | `hyperlink` | null |
| Shapes | always | `booleanOperation` | always written |
|  |  | `arcData` | full ellipse (0 → 2π, innerRadius 0) |
|  |  | `pointCount` | always written |
| Prototype/handoff | always | `reactions` | [] |
|  |  | `devStatus` | null |

Values that are `null` or absent on a node type are never written.

## Variables

`resolvedValuesByMode` follows alias chains (max depth 20). An alias into the same
collection keeps the mode; an alias into another collection uses that collection's default
mode, and the variable is marked `"crossCollectionDefaultMode": true`. A cycle or an
unreadable variable resolves to `null` (see warnings in `export.json`).

## Asset rules

- PNG: every visible FRAME, COMPONENT, COMPONENT_SET, INSTANCE or GROUP screen, at the
  chosen scale, capped so the longest side is at most 8192 px. Screens longer than
  4096 px at 1× also get one PNG per visible frame-like child (`parts`).
- SVG: the topmost visible node of at most 256 px whose subtree contains only vector
  shapes inside frames, groups, components or instances, with no text and no image/video
  fills, and at least one shape that is not a rectangle. Instances share the file of their
  main component.
- Images: the original bytes of every IMAGE fill; the extension comes from the file header.
