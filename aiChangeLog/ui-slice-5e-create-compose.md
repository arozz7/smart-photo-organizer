# UI slice 5e: Create and Compose on the colour tokens

Last group of slice 5 (rules in `ui-slice-5a-library.md`).

- **Files:** `views/Create`, `views/Compose`, `CreativeToolsPanel`, `CreativeOperationsBar`, `LayerRow`.
- **Change:** palette classes replaced by tokens; the operation buttons set their text colour per state (accent contrast when active). The canvas files (`TransformBox`, `MaskEditorOverlay`, `useCreativeCanvas`) and the photo-overlay files keep their raw colours, listed in the palette guard.
- **Slice 5 result:** the palette guard went from 2,656 to under 100 palette classes. What is left are the allowed overlay and canvas files and white/black used over photos.
- **Look:** not yet seen in the running app. Tests: frontend suite passes.
