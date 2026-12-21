# Unused code sweep, group F: old face-model leftovers and unused packages

Removed:
- `public/models` (20 MB of browser face-model files that were shipped inside every build) and `scripts/download-models.js`.
- Packages nothing imports: `@vladmandic/face-api`, `@vladmandic/human` (its models were what `public/models` held),
  `electron-store`, `@types/react-window`, `@types/react-virtualized-auto-sizer`. `package-lock.json` updated.
- `public/vite.svg`, `electron-vite.svg`, `electron-vite.animate.svg`.
- `.gitattributes` (its only rule sent `*.pth` model files to Git LFS; no model files are tracked any more).

Already done by the clean new repository: the enhancement and engine weights (`gfpgan/weights`, `src/python/weights`) are not tracked
(both folders stay ignored; the files stay on disk), and the cut-out photo image is gone. Decision 2 therefore needs nothing more.
