# Unused and dead code: candidates

Status: **APPROVED 2026-11-29.** Removed so far, with the privacy clean-up: group G; from E `debug_scan.py` and `debug_diagnosis.jpg`; from F the photo cut-out, and the model weights are no longer tracked. Searched on the code of pull requests #103 and #104.

## How it was found, and the limits
The TypeScript compiler was asked who refers to every file, export, class member and context or component property; channel names between the processes were matched as text; Python was searched by name. Name searches then removed false alarms (calls through untyped variables, channel names built at run time, framework hooks). Before each removal the full check runs, and a removal can uncover more (a query used only by a removed handler), so each group gets a second search.

## Two problems found on the way
1. **A button that does nothing:** after the AI runtime installs, "Restart now" calls `app:relaunch`, which has no handler (`ModelDownloader.tsx`). Proposed: add the handler, with a test.
2. **An open door to the database:** the unused channel `db:query` runs any SQL the window sends. Removed in group A, first.

## Recommended for removal

### A. Channels the window never calls (10)
`db:query`, `db:restoreFace`, `db:deleteFaces`, `db:unconfirmFaces`, `db:getRecoveredFaces`, `db:recoverFaces`, `person:getPeopleWithAlerts`, `ai:addFacesToVectorIndex`, `ai:searchIndex`, `ai:verifyFace`.

### B. Age and pose backfill (replaced by Face Data Health)
`BackgroundAgeRescanService` (433 lines) and its test; `AgeBackfillCard`, `useAgeBackfill`, `usePoseBackfill`; 5 age and 2 pose channels; 2 messages nobody listens to; queries only these use.
**One behaviour change:** an age pass that was interrupted long ago would no longer resume when the app starts.

### C. Window files never loaded (with B: 12 files, about 1,090 lines)
`AIStatus`, `AssignmentBadge`, `FaceGrid`, `FaceGridItem`, `GridSizeContext` (and test), `useMergedBuckets` (and test), `useWindowSize`, `types/Settings.ts`, `electron/utils/dbHelpers.ts`. A commented-out listener for `backend-ready` in `LoadingScreen`.

### D. Unused methods, exports and properties
- Repositories: `AppStateRepository.isScanPaused`, `wasLastShutdownClean`; `BucketRepository.getBucketsWithCounts`; `DuplicateGroupRepository.getPendingGroups`, `deleteGroup`; `FaceRepository.unassignFaces`, `getFacesByBucket`, `cleanupDuplicates`.
- Used only by their own tests: `FaceRepository.getUnclusteredFaces`, `getFaceById`, `getAllDescriptors`, `countOrphanedFaces`; `PrsClient.pollUntilDone`; `l2Distance`; `rankingLogit`; `isStandardImageExtension`.
- Engine side: `PythonAIProvider.rotateImage` (also in its interface), `addToIndex`; `ProfileIndex.size`; the copy `FaceService.AUTO_ASSIGN_DEFAULTS`; `MAIN_DIST`; `getExifTool` and `extractPreview` in `scanner.ts`; `ImageMetadata`; `StoreSchema` and `store`; the `Person` type.
- Properties nobody reads: `isModelReady`, `clusterFaces` (AI context); `faces`, `ignoreFaces`, `matchFace`, `getUnassignedCount` (people context); `loadFolders` (scan context); `removeToast`; `ToastProps.id`; `GroupNamingModalProps.people`; `ClusterToolbarProps.totalCount`; `PhotoMetadataProps.isScanning`, `setIsScanning`.

Kept on purpose: `EventLoopLagMonitor.stop` and `ProfileMatchService.whenReady`, which tests need to stop or wait for background work.

### E. Python
`facelib/adaface_embedding.py`, `debug_scan.py`, `verify_insightface_gpu.py`, `test_refactor.py`, `debug_diagnosis.jpg`; `enhance._download_model`, `adaface.get_model_info`, `faces.clear_model_cache`, `utils.get_transformers`, both SAM 3 `cleanup` methods; engine commands the app never sends: `add_to_index`, `save_index`, `get_mean_embedding`, `health_check` (with its handling in `PythonAIProvider`). The test in `test_enhance.py` that patches `_download_model` changes with it. Needs an engine rebuild.

### F. Old face-model leftovers
- `public/models` (**20 MB shipped inside every build**), `scripts/download-models.js` and the `@vladmandic/face-api` package.
- The two files tracked under `gfpgan/weights` (about 190 MB): the enhancement library downloads them into that folder, relative to where it runs. Stop tracking them and ignore the folder; the files stay on disk.
- Unused packages: `electron-store`, `@types/react-window`, `@types/react-virtualized-auto-sizer`.
- `public/vite.svg`, `electron-vite.svg`, `electron-vite.animate.svg`, and `uploaded_image_1767747641428.png`, **a small cut-out of a real photo** that is tracked and shipped with the app. Removing it does not take it out of the git history.

### G. One-off scripts
35 debug and repair scripts directly in `scripts/` and in `scripts/debug/` (about 1,750 lines) that nothing calls. Kept: the build, test, check, release and fixture scripts, and `bump-version.ps1`. `rebuild-sqlite-node.cjs` is removed only after confirming `run-tests.cjs` does its job.

## Decisions (approved 2026-11-29: the recommended choice in each)
1. **The web server mode of the engine** (`src/python/api`, `API_MODE=http`, and the fallback to it in `PythonAIProvider`). The app never switches it on: nothing calls the check that would. It has its own tests and may be useful for debugging. Recommended: remove.
2. **About 415 MB of model files stored in git** (Git LFS, `src/python/weights`). Not code. The engine can download missing weights, but whether a development run or the engine build needs these copies is not yet checked. Recommended: check, then stop tracking them (the files stay on disk).
3. **A resume step that is never called:** `FaceDataUpgradeService.resumeIfNeeded`. After a restart, a half-finished face data upgrade waits until it is started by hand. Recommended: connect it at start-up, as interrupted work should be picked up; the alternative is to remove it.

Left alone: about 280 declarations marked `export` that only their own file uses. They run and are used; only the keyword is extra.

## Order and safety
One branch, one commit per group, A to G. For each: full `verify.ps1`; for E a rebuilt engine; at the end a built app. Tests that only cover removed code are removed with it.

**Keeping it clean:** turn the search into `scripts/dev/unused-code.cjs`, run by `verify.ps1`, with the kept exceptions listed, so new unused code fails the check. First it has to learn the two ways handlers are registered that it now misses (through a helper, and with a built-up name such as `${prefix}:getStatus`).

## Status (2026-12-05)
Done, one commit per group on branch `chore/unused-code-sweep`: A (channels), B (age and pose backfill), C (window files), D (methods, exports and
properties, in three commits), E (engine commands and helpers, with the web server mode), F (old face-model files and packages), G (one-off scripts, done earlier).
Decision 1: web server mode removed. Decision 2: nothing left to do (the new repository tracks no model files). Decision 3: `resumeIfNeeded` removed,
not connected: stopping an upgrade leaves its "active" flag set, so connecting it would restart an upgrade the user had stopped.
Still open: the `scripts/dev/unused-code.cjs` check, and the rebuilt engine and app (done once at the end).
Kept: `vector_store.add_vectors` (only a test uses it now) and `AppStateRepository.recordCleanShutdown` (writes a flag nothing reads), both noted in their change logs.
