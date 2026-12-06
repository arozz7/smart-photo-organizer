# UI slice 8: icons move to lucide

Plan: `docs/plans/ui-retrofit-plan.md`, slice 8. The dependency was approved by the owner on 2026-12-06 (lucide-react 1.88.0, ISC licence, React 18 supported).

- **Added:** `lucide-react ^1.88.0`. **Removed:** `@radix-ui/react-icons` (nothing imports it any more; a guard test checks that). Other Radix packages (dialog, slider, switch and so on) stay.
- **Radix icons:** all uses in 25 files replaced, names mapped one to one (for example `Cross2Icon` to `XIcon`, `GearIcon` to `SettingsIcon`, `MagnifyingGlassIcon` to `SearchIcon`, `ShadowIcon` to `BlendIcon`).
- **Hand-drawn SVGs:** the ones that were an exact known icon (close, check, trash, search, chevron, refresh, clock, pause, bolt, warning triangle, user, eye, ban) are now lucide icons: 133 inline `<svg>` tags became 55. The rest (spinners with a circle and a path, charts, custom drawings, brand artwork) are left as they are.
- **Size:** lucide draws 24 px by default and Radix drew 15 px, so `index.css` gives a lucide icon without its own size class 16 px.
- **Guard:** `uiRulesGuard.test.ts` fails if `@radix-ui/react-icons` is imported again and checks the size rule.
- **Look:** icons are slightly different shapes (2 px strokes, round caps); not yet seen in the running app. Tests: frontend suite passes.
