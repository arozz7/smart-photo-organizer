# UI slice 6: Sand theme and the Appearance choice

Plan: `docs/plans/ui-retrofit-plan.md`, slice 6.

- **Choice:** Settings > Appearance: Graphite (default), Sand, or Follow the system. Saved in `config.json` (`appearance`), applied at once as `data-theme` on the page root, and followed live when the system changes.
- **Code:** `electron/core/services/appearance.ts` (pure: `parseAppearance` fails closed to Graphite, `resolveTheme`, `firstPaintColor`, `nativeThemeSource`); `ConfigService.getAppearance/setAppearance`; `electron/ipc/appearanceHandlers.ts` (`appearance:get`, `appearance:set`, Zod `setAppearanceSchema`); `windowManager` paints the window with the theme's surface-0 colour and sets the native theme (frame, menus); `src/context/AppearanceContext.tsx`; `src/components/settings/AppearanceSection.tsx`; the provider is mounted in `main.tsx`.
- **Page and charts:** `index.html` body uses the tokens; the dashboard charts (library health ring, stats ring, location map and legend) and the transparency checkerboard use token variables instead of fixed hex values, so they follow the theme. Left as they are (data colours or canvas drawing): the location scale, the collage canvas fill, the creative canvas files.
- **Tests:** `appearance.test.ts` (first-paint colours equal the `tokens.css` surface-0 values), `appearanceHandlers.test.ts`, `AppearanceContext.test.tsx`, `AppearanceSection.test.tsx`.
- **Docs:** README and user manual describe Appearance.
- **Look:** Sand has not been seen in the running app: needs the owner's look; the contrast rules are tested for both themes.
