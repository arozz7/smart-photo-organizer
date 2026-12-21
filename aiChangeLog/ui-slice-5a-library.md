# UI slice 5a: Library and photo pages on the colour tokens

Plan: `docs/plans/ui-retrofit-plan.md`, slice 5 (screens, one commit per group). This is the first group.

- **Files:** `src/views/Library.tsx`, `FilterPanel`, `FilterBuilder`, `FloatingActionBar`, `SelectionControls`, `SendToButton`, `PhotoMetadata`, `PhotoActions`, `PhotoDetail`, `LibraryPhotoPickerModal`. Not in this group: `PhotoViewer`, `FaceOverlay`, `BeforeAfterSlider` (labels and controls drawn over photos; they keep white and black, and are done with the photo-overlay files).
- **Change:** palette classes (`gray`, `indigo`, status hues) replaced by the tokens following the token map in `DESIGN.md`: panels `surface-0..3`, text `text-primary/secondary/tertiary`, lines `border` and `border-strong`, actions and links `accent`, status `danger/success/warning/info`, modal backdrops `scrim`. Text on a solid accent fill uses `accent-contrast`, on a solid status fill `surface-0`, so it stays readable in both themes. Hover colours that would equal the resting colour were dropped. Labels over photos stay white.
- **Palette guard:** 2,656 to 2,345 palette classes, 527 to 482 white/black; no palette class is left in these files (baseline lowered).
- **Look:** Graphite only until slice 6; there is no layout change. Not yet seen in the running app: needs the owner's look.
- **Tests:** none added (class names only); the 599 frontend tests and the palette guard pass.
