# Removed list and Restore (phase 5 of the remove-non-faces plan)

## Fixed (gap in phase 2, found while planning Restore)
A scan that detects the same box as a removed face matched it as "a stored face seen again" and updated it, which would have written a description back into a removed record. `FaceService.processAnalysisResult` now skips a detection that matches a removed face (it stays a remembered box). A clean rescan still replaces every face of a photo, removed ones too, as it does for ignored faces.

## Changed
- `FaceRemovalRepository`: `countRemoved()`, `listRemoved(source, offset, limit)` (latest removal first, with the photo to cut the face from), `restore(ids)` (deletes removed faces only, returns the photos).
- `RemovedFaceRestoreService` (+ `RemovedFaceRestoreDeps`): deletes, answers at once, then scans each photo with a normal scan (not clean: the other faces of the photo are not touched), one at a time; a failing photo does not stop the others.
- IPC `removed:list` and `removed:restore` (zod `.strict()`, at most 500 per page and 200 per restore).
- UI: Edge Cases tab **Removed** (`RemovedFaces`, `useRemovedFaces`): filter by who ignored the face, counts, read-only grid, **Restore** with a confirmation that says the old description cannot come back. The tab count shows a dash until the tab has been opened.
- README, user manual.

## Tests added
Scan skips a removed face; repository list, filter, count, restore; restore service (order, one photo at a time, failure, nothing to do); handlers (validation, limits); hook (loads only when open, filter, restore, 200 per call, failure); panel.

## Risks
- Restore needs the photo file; a missing file is skipped (the face stays deleted, its box is no longer remembered). A restored face the detector no longer finds is gone.
- Restore of many faces scans many photos with the AI engine, in the background and one at a time.
