# UI retrofit to the shared guidelines (plan)

Status: **APPROVED 2026-11-29**, each recommendation below as written. Progress: slices 1 (app icon), 2 (tokens, no visible change) 3 (window) and 4 (shell and shared pieces, awaiting the look gate) done 2026-12-05; no component has been changed yet.

**Progress 2026-12-06:** slices 1 to 6 built (5 in five commits, 5a to 5e, `aiChangeLog/ui-slice-5*.md`; 6 Sand theme and Appearance setting). Slice 7 is partly done (7a: focus ring, reduced motion, type floor, no `transition-all`, enforced by `uiRulesGuard.test.ts`); still open in 7: accessible names for icon-only buttons, live regions, empty/loading/error states per screen, type scale names, dialogs sized to the window. Slice 8 (lucide-react 1.88.0, approved by the owner 2026-12-06) is built: Radix icons removed, the 78 exact-match hand-drawn SVGs replaced, 55 custom SVGs left (spinners, charts, artwork). Slice 9 (README pictures) waits for the owner's look at 5 and 6 in a build, since the pictures show the finished design. None of slices 5 to 7 has been seen in the running app yet.

The brief is `DESIGN.md`. The rules are the shared UI guidelines v0.3. ClearFrame, the first app to adopt them, is the model for method.

## Where the app stands (measured 2026-11-29 on 137 `.tsx` files, including the new Queues panels)

| Rule | Today |
|---|---|
| Tokens only | No colour tokens: 2,832 palette classes in 119 files, 563 `white`/`black` classes in 103 files, raw colour values in 12 component files and one hook |
| Themes | Dark only, hard-coded; the window paints `#111827` first |
| Visible focus | 47 places remove the outline: 18 add a ring, 20 only change a border or background, 9 show no other cue on that line (some are containers, some are controls such as slider thumbs) |
| Hover and selected | The active sidebar item is shown by colour fill alone |
| Status | Symbol, word and colour on the Queues page; elsewhere not yet reviewed |
| Motion | 54 `transition-all`; 89 animation classes; reduced motion handled in 2 files |
| Type scale | 71 text sizes below the 11 px floor (67 at 10 px); about 400 uses of Tailwind's 12, 18, 24 px and larger sizes, which are not on the scale |
| Accessible names, live regions | 357 buttons; `aria-label` in 28 files; live regions in 2 |
| Icons | Radix icons in 25 files, 137 hand-drawn SVGs, lucide in none |
| Minimum window | None set |
| Window memory | Size and position saved. The off-screen check never rejects anything (`getDisplayMatching` always returns a display); maximised state not saved |
| Narrow windows | Fixed dialog widths up to 900 px with no maximum; fixed side panels on Create (320 + 288 px); a 680 px minimum width in the creative tools panel |
| Primitives, font | Radix and Inter: already as the guidelines want |

Not checked: the running app, real window sizes and display scaling, keyboard walk-through, screen reader.

## Decisions (approved 2026-11-29: the recommended choice in each)

1. **Themes.** Recommended: Graphite (dark, default) and Sand (light, all but the brand ivory), plus follow the system. The shared neutral Light theme can be added later without touching components.
2. **Class names.** Recommended: the same as ClearFrame ended with (`bg-surface-1`, `text-text-primary`, `border-border`), so the apps read alike. Alternative: short names (`text-ink`, `text-muted`, `border-line`), easier to read but different per app. The token names themselves stay shared either way.
3. **Minimum window.** Recommended: 1100 x 700, recorded as a deviation, with the window never opened larger than the screen (as ClearFrame does). That the current layouts fit it is inferred from their fixed widths (Create: 256 + 320 + 288 px of side panels; creative tools: at least 680 px), not checked in a window. Known cost: 700 px of height does not fit the 640 px or so usable on a 1080p laptop at 150 percent scaling. Alternative: 800 x 560 with a sidebar rail and panels that become drawers: more work, one extra slice. The default 640 x 480 needs the most rework.
4. **Order against part C** (the background work panel). Recommended: the public repository clean-up (`privacy-cleanup-plan.md`), unused-code removal, then slices 1 to 4, then part C built with the new tokens.
5. **How the brand is applied** (replaces the earlier indigo proposal). Recommended, and written into `DESIGN.md`:
   - sage is the accent: `#89977d` on Graphite, the darker `#555e4e` on Sand. Both pass the shared contrast rules. **This visibly changes the dark theme:** filled buttons become sage with near-black text, because white on that sage is only about 3.1:1;
   - amber, deep sage and soft sage stay in the logo and icon. Amber is too close to the warning colour for suggestions or highlights;
   - dark mode uses neutral Graphite, not the brand's green-tinted surfaces (sage as supplied fails on them, and they would need a recorded deviation);
   - Montserrat only in the wordmark. Using it for headings, as the brand guide says, would be a recorded deviation and another bundled font.

6. **The supplied artwork.** The SVG files differ from the brand board:
   - the board shows an aperture of overlapping blades with an open centre; the SVGs draw flat wedges around a dot, which reads as a pie chart;
   - in both logo files the aperture is placed about 22 px left of and 32 px above the camera's centre, and crosses its top edge;
   - the logo text is live type, so without Montserrat installed it falls back to another font;
   - there is no logo for dark backgrounds, and at 16 px the icon is unreadable.
   Recommended: I redraw the SVGs to match the board and you approve them from rendered pictures before anything uses them. Alternatives: you export new vectors from your design tool, or the SVGs are used as they are with only the logo's placement fixed. Turning the wordmark into shapes needs the Montserrat font file (free, open licence), downloaded once and not shipped.

7. **Tagline.** The brand guide says "Smarter Photos. Private by Design."; the board says "Your memories. Always in your control." Recommended: the guide's, on its own.

Also approved: no white surround around photos yet; no compact density.

## Slices (one commit each, so any one can be reverted)

Every slice: tests first, `scripts/dev/verify.ps1`, a change-log entry, and pictures taken from a throwaway preview with made-up data (never the live window). The owner's look in the running app closes each visible slice.

1. **App icon.** The redrawn artwork is approved and in `docs/branding/`. A script that makes the PNG and ICO sizes (using the image library the app already has), and the new icon for the window, installer, splash and loading screen. Tests: each size exists with the right dimensions. Visible, but only the icon and the splash.
2. **Tokens, no visible change.** Contrast test first (the shared rules, both themes, the accent pair, the chart colours). Add the token file and the Tailwind mapping. Add a guard test that records each file's count of palette classes and raw colours and fails when a count rises; photo-overlay files are listed as allowed. Point `docs/specs/design_spec.md` section 5 to `DESIGN.md`.
3. **Window.** Minimum size, off-screen check against the displays' work areas (tested as a pure function), maximised state, clamp to the screen.
4. **Shell and shared pieces** in Graphite: sidebar (short "SPO" logo in its header; tint plus bar), status line, buttons, fields, dialogs, menus, toasts, empty state and spinner, accent focus ring. **First visible change and the look gate.**
5. **Screens**, one commit per group, lowering the guard counts: Library and photo view (neutral stage); People; Queues and Settings; Home, Search, Locations, Tools, Duplicates; Create and Compose.
6. **Sand theme** and follow the system, with the Appearance choice in Settings and the first-paint colour. Only possible once the screens use tokens.
7. **Component pass** with the review checklist: focus, keyboard, names, live regions, empty, loading and error states, motion, type sizes (Tailwind's size names mapped to the scale in one place), dialogs inside the window.
8. **Icons to lucide.** Adds `lucide-react` (licence and version checked and shown to you first) and removes `@radix-ui/react-icons`.
9. **README.** New screenshots and recordings of the finished design, made with the sample picture folders and made-up names, never the real library. The text is brought up to date at the same time, including the changes made since it was last written. Not before the design is done.

Slices 5 and 7 are large and will be several commits. Files over the size limit that a slice touches (`People.tsx`) are not split here; a split is its own plan.

## Acceptance for the whole
`verify.ps1` passes; no palette class or hex value outside the allowed files; pictures in both themes at the minimum window, 1280 x 720, 1920 x 1080 and 2560 x 1440, and at 150 percent scaling; keyboard reach checked; the owner accepts the look.

## Feedback for the guidelines (to pass to the studio)
- The `ui-design` and `ui-review` skills say guidelines v0.2 in their text; the guidelines are v0.3.
- A second app is likely to want a minimum window above 640 x 480, which the guidelines say opens a proposal.
- An app's current accent (indigo-500 here) and a new brand's colours can fail the contrast rules; the adoption steps could say to test them first.
