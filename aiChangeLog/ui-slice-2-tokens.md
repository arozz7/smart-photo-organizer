# UI retrofit, slice 2: colour tokens (no visible change)

New:
- `src/styles/tokens.css`: the shared 18 colour tokens plus `chart-1..3` and `shadow`, for Graphite (dark, the default, applied everywhere for now) and Sand
  (light, `data-theme="sand"`). The accent is the brand sage: `#89977d` on Graphite (button text `#0a0a0a`), `#555e4e` on Sand (button text white).
  The selection tint `accent-subtle` is the accent at 14 percent over the panel.
- `src/index.css`: imports the tokens and maps each to a Tailwind colour name (`bg-surface-1`, `text-text-primary`, `border-border`, `bg-accent`, ...).
  Nothing uses them yet, so the window looks the same.
- `tests/frontend/unit/tokens/themeContrast.test.ts` (written first): the shared contrast rules for both themes, 46 checks. Text on every surface,
  accent as text and focus ring, text on a filled accent button at rest, hover and pressed, status colours as text, control outlines, neutral stage,
  selection tint, accent at least 40 apart from the status colours, hover and selected rows, danger tints, chart colours (3:1, distinct), the brand accent pair, and the Tailwind mapping.
- `scripts/dev/palette-scan.cjs`, `scripts/dev/palette-baseline.json` and `tests/frontend/unit/tokens/paletteGuard.test.ts`: records, per file, the palette classes
  (`bg-gray-800`), white/black classes (`text-white`) and raw colour values. The test fails when any file gains one; counts can only go down.
  After lowering counts run `npm run tokens:baseline`. Raw colours are allowed in four files where they are drawn on photographs:
  `TransformBox.tsx`, `MaskEditorOverlay.tsx`, `useCreativeCanvas.ts` and `CreativeOperationsBar.tsx` (the user-picked fill and tint colours).
- Baseline today: 2,778 palette classes, 543 white/black classes, 62 raw values in 121 files.
- `docs/specs/design_spec.md` section 5 now points to `DESIGN.md`.

Found, not changed: `src/App.css` is the Vite starter stylesheet. Nothing imports it, so it is dead code (3 of the raw colours); remove it with your say-so.
