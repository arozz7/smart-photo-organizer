# Unused code sweep, group D2: leftover engine-side helpers and types

Removed (nothing called or imported them):
- `IAIProvider.rotateImage` and the empty `PythonAIProvider.rotateImage` (rotation goes through `PhotoService.rotatePhoto`).
- `PythonAIProvider.addToIndex` (sent `add_faces_to_vector_index`; the engine command goes in group E).
- `FaceService.AUTO_ASSIGN_DEFAULTS` (the original stays in `AutoAssigner`).
- `ProfileIndex.size`, `MAIN_DIST` in `electron/main.ts`, `getExifTool` / `extractPreview` wrappers in `electron/scanner.ts`,
  `ImageMetadata`, `StoreSchema`, and the renderer `Person` type.
- Test mocks of `addToIndex` / `rotateImage`.

Behaviour: none changed. Properties of React contexts that nothing reads follow in D3.
