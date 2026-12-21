# UI retrofit, slice 1: app icon

New: `scripts/branding/make-icons.cjs` (`npm run icons`) makes the icon files from the approved artwork in `docs/branding/icons`.
Sizes of 32 px and below use the small artwork (the aperture alone), larger sizes the full camera on the ivory tile.

Files written (replacing the old icon): `build/icon-1024.png` (installer), `build/icon.ico` (16, 24, 32, 48, 64, 128, 256 px; used for the exe and shortcuts),
`public/icon.png` (512 px; the window, the splash screen, the loading screen and the page icon use it).
`electron-builder.json5` now uses `build/icon.ico`.

Tests: `tests/backend/unit/branding/makeIcons.test.ts`: exact sizes, small artwork at 32 px and below, .ico structure (each entry is a PNG of its stated size),
and that the committed files equal what the script makes from the current artwork.

Left alone: `build/icon.png` (an old JPEG the build no longer uses). Remove it with your say-so.
Look: pictures from the artwork only (no live window). The icon appears in the window, the taskbar and the splash after the next build.
